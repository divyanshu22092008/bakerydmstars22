const path = require('path');
const express = require('express');
const helmet = require('helmet');
const { rateLimit } = require('express-rate-limit');
const cookieParser = require('cookie-parser');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { isValidObjectId } = require('mongoose');
const { User, Design, Order } = require('./models');
const O = require('./public/js/options');

/* ---------- validation helpers: sab input ko type me force karte hain (NoSQL injection band) ---------- */
class Bad extends Error { constructor(msg, code = 400) { super(msg); this.code = code; } }
const str = (v, label, max = 200, required = true) => {
  if (v === undefined || v === null || v === '') { if (required) throw new Bad(`${label} zaroori hai`); return ''; }
  if (typeof v !== 'string' || v.length > max) throw new Bad(`${label} galat hai`);
  return v.trim();
};
const num = (v, label, min, max) => {
  const n = Number(v);
  if (v === '' || v === null || v === undefined || !Number.isFinite(n) || n < min || n > max) throw new Bad(`${label} ${min} se ${max} ke beech ho`);
  return n;
};
const match = (v, re, label, required = true) => {
  const s = str(v, label, 100, required);
  if (s && !re.test(s)) throw new Bad(`${label} ka format galat hai`);
  return s;
};
const oneOf = (v, list, label) => { if (!list.includes(v)) throw new Bad(`${label} chuno`); return v; };
const color = (v) => match(v, /^#[0-9a-f]{6}$/i, 'Colour');
const loc = (v) => ({ lat: num(v?.lat, 'Map location', -90, 90), lng: num(v?.lng, 'Map location', -180, 180) });
const image = (v) => {
  if (!v) return '';
  if (typeof v !== 'string' || v.length > 700000 || !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(v)) throw new Bad('Sirf chhoti JPG/PNG/WEBP photo');
  return v;
};
const id = (v) => { if (typeof v !== 'string' || !isValidObjectId(v)) throw new Bad('Nahi mila', 404); return v; };
const km = (a, b) => {
  const r = Math.PI / 180, dLat = (b.lat - a.lat) * r, dLng = (b.lng - a.lng) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLng / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
};

/* ---------- order status flow: kaun kis status se kis status par le ja sakta hai ---------- */
const FLOW = {
  bakery: {
    quote_requested: ['quoted', 'rejected'], quoted: ['rejected'], placed: ['accepted', 'rejected'],
    accepted: ['baking'], baking: ['decorating'], decorating: ['packed'],
    packed: ['out_for_delivery'], out_for_delivery: ['delivered'],
  },
  customer: { quote_requested: ['cancelled'], quoted: ['accepted', 'cancelled'], placed: ['cancelled'] },
};

module.exports = () => {
  const app = express();
  app.set('trust proxy', 1);
  const streams = new Map(); // orderId -> Set<res> (live tracking)

  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        'img-src': ["'self'", 'data:', 'https://tile.openstreetmap.org'],
        'upgrade-insecure-requests': process.env.NODE_ENV === 'production' ? [] : null,
      },
    },
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' }, // OSM tiles ko referrer chahiye
  }));
  app.use(express.static(path.join(__dirname, 'public')));
  app.use('/leaflet', express.static(path.join(__dirname, 'node_modules/leaflet/dist')));
  app.use('/api', rateLimit({ windowMs: 15 * 60e3, limit: 1500, standardHeaders: true, legacyHeaders: false }));
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  // CSRF: dusri website se aayi write request block
  app.use('/api', (req, res, next) => {
    const origin = req.get('origin');
    if (req.method !== 'GET' && origin && new URL(origin).host !== req.get('host')) return next(new Bad('Blocked', 403));
    res.set('Cache-Control', 'no-store');
    next();
  });

  const h = (fn) => (req, res, next) => fn(req, res, next).catch(next);
  const auth = (role) => h(async (req, res, next) => {
    let uid;
    try { uid = jwt.verify(req.cookies.token, process.env.JWT_SECRET, { algorithms: ['HS256'] }).uid; } catch { throw new Bad('Pehle login karein', 401); }
    req.user = await User.findById(uid);
    if (!req.user) throw new Bad('Pehle login karein', 401);
    if (role && req.user.role !== role) throw new Bad('Aapko iski permission nahi', 403);
    next();
  });
  const login = (res, user) => {
    res.cookie('token', jwt.sign({ uid: user.id }, process.env.JWT_SECRET, { expiresIn: '7d' }),
      { httpOnly: true, sameSite: 'strict', secure: process.env.NODE_ENV === 'production', maxAge: 7 * 864e5 });
    const u = user.toObject(); delete u.passwordHash;
    res.json(u);
  };

  /* ---------- auth ---------- */
  const authLimit = rateLimit({ windowMs: 15 * 60e3, limit: 20, message: { error: 'Bahut zyada koshish, 15 minute baad try karein' } });

  app.post('/api/register', authLimit, h(async (req, res) => {
    const b = req.body;
    const data = {
      role: oneOf(b.role, ['customer', 'bakery'], 'Role'),
      name: str(b.name, 'Naam', 60),
      email: match(b.email, /^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Email').toLowerCase(),
      phone: match(b.phone, /^[6-9]\d{9}$/, '10 digit mobile number'),
    };
    const password = str(b.password, 'Password', 72);
    if (password.length < 8 || !/[a-z]/i.test(password) || !/\d/.test(password)) throw new Bad('Password me 8+ characters, ek letter aur ek number ho');
    if (data.role === 'bakery') {
      const k = b.bakery || {};
      data.bakery = {
        shopName: str(k.shopName, 'Bakery ka naam', 80),
        description: str(k.description, 'Description', 500),
        address: str(k.address, 'Address', 250),
        city: str(k.city, 'City', 60),
        pincode: match(k.pincode, /^\d{6}$/, 'Pincode'),
        fssai: match(k.fssai, /^\d{14}$/, 'FSSAI number (14 digit)'),
        gstin: match(k.gstin, /^[0-9A-Z]{15}$/, 'GSTIN', false),
        openTime: match(k.openTime, /^\d\d:\d\d$/, 'Opening time'),
        closeTime: match(k.closeTime, /^\d\d:\d\d$/, 'Closing time'),
        radiusKm: num(k.radiusKm, 'Delivery radius (km)', 1, 50),
        specialities: str(k.specialities, 'Speciality', 200, false),
        location: loc(k.location),
      };
      data.approved = process.env.REQUIRE_APPROVAL !== 'true';
    }
    data.passwordHash = await bcrypt.hash(password, 12);
    try { login(res, await User.create(data)); } catch (e) {
      if (e.code === 11000) throw new Bad('Is email se account pehle se hai', 409);
      throw e;
    }
  }));

  app.post('/api/login', authLimit, h(async (req, res) => {
    const email = str(req.body.email, 'Email', 100).toLowerCase();
    const role = oneOf(req.body.role, ['customer', 'bakery'], 'Role');
    const user = await User.findOne({ email, role }).select('+passwordHash');
    if (!user || !(await bcrypt.compare(str(req.body.password, 'Password', 72), user.passwordHash))) throw new Bad('Email ya password galat hai', 401);
    login(res, user);
  }));
  app.post('/api/logout', (req, res) => res.clearCookie('token').json({ ok: true }));
  app.get('/api/me', auth(), (req, res) => res.json(req.user));

  /* ---------- bakeries & designs ---------- */
  // Public list: sirf safe fields (email/GSTIN nahi)
  const PUBLIC = 'bakery.shopName bakery.description bakery.address bakery.city bakery.pincode bakery.openTime bakery.closeTime bakery.radiusKm bakery.specialities bakery.location bakery.fssai';
  app.get('/api/bakeries', h(async (req, res) => {
    res.json(await User.find({ role: 'bakery', approved: true }, PUBLIC).limit(200).lean());
  }));

  app.get('/api/designs', h(async (req, res) => {
    const q = {};
    if (req.query.bakery) q.bakery = id(req.query.bakery);
    if (req.query.theme) q.theme = oneOf(req.query.theme, O.themes, 'Theme');
    const approved = await User.find({ role: 'bakery', approved: true }).distinct('_id');
    q.bakery = q.bakery ? { $in: approved.filter((a) => String(a) === q.bakery) } : { $in: approved };
    res.json(await Design.find(q).sort('-createdAt').limit(100).populate('bakery', 'bakery.shopName bakery.city').lean());
  }));

  app.post('/api/designs', auth('bakery'), h(async (req, res) => {
    const b = req.body;
    if (await Design.countDocuments({ bakery: req.user.id }) >= 50) throw new Bad('Max 50 designs');
    res.json(await Design.create({
      bakery: req.user.id,
      name: str(b.name, 'Design ka naam', 60),
      theme: oneOf(b.theme, O.themes, 'Theme'),
      flavour: oneOf(b.flavour, O.flavours, 'Flavour'),
      description: str(b.description, 'Description', 300, false),
      pricePerKg: num(b.pricePerKg, 'Price per kg', 100, 20000),
      color: color(b.color),
      image: image(b.image),
    }));
  }));
  app.delete('/api/designs/:id', auth('bakery'), h(async (req, res) => {
    const r = await Design.deleteOne({ _id: id(req.params.id), bakery: req.user.id });
    if (!r.deletedCount) throw new Bad('Nahi mila', 404);
    res.json({ ok: true });
  }));

  /* ---------- orders ---------- */
  app.post('/api/orders', auth('customer'), h(async (req, res) => {
    const b = req.body, c = b.cake || {};
    const bakery = await User.findOne({ _id: id(b.bakery), role: 'bakery', approved: true });
    if (!bakery) throw new Bad('Bakery nahi mili', 404);
    const design = b.design ? await Design.findOne({ _id: id(b.design), bakery: bakery.id }) : null;
    if (b.design && !design) throw new Bad('Design nahi mila', 404);

    const cake = {
      flavour: oneOf(c.flavour, O.flavours, 'Flavour'),
      shape: oneOf(c.shape, O.shapes, 'Shape'),
      weight: oneOf(Number(c.weight), O.weights, 'Weight'),
      tiers: num(c.tiers, 'Tiers', 1, 3),
      color: color(c.color),
      accent: color(c.accent),
      toppings: (Array.isArray(c.toppings) ? c.toppings : []).filter((t) => O.toppings.includes(t)),
      message: str(c.message, 'Cake message', 40, false),
      eggless: c.eggless === true,
      notes: str(c.notes, 'Notes', 600, false),
      photo: image(c.photo),
    };
    const location = loc(b.location);
    const dist = km(bakery.bakery.location, location);
    if (dist > bakery.bakery.radiusKm) throw new Bad(`Ye bakery ${bakery.bakery.radiusKm} km tak deliver karti hai, aap ${dist.toFixed(1)} km door hain`);
    const deliverAt = new Date(str(b.deliverAt, 'Delivery date', 40));
    if (!(deliverAt - Date.now() > 3 * 36e5)) throw new Bad('Delivery kam se kam 3 ghante baad ki chunein');

    // Price hamesha server calculate karta hai; custom cake par bakery quote deti hai
    const custom = !design;
    const status = custom ? 'quote_requested' : 'placed';
    res.json(await Order.create({
      customer: req.user.id, bakery: bakery.id, design: design?.id,
      title: design ? design.name : 'Custom Cake',
      custom, cake,
      price: design ? Math.round(design.pricePerKg * cake.weight) : undefined,
      address: str(b.address, 'Delivery address', 250),
      phone: match(b.phone, /^[6-9]\d{9}$/, '10 digit mobile number'),
      location, deliverAt, status,
      history: [{ status, at: new Date() }],
    }));
  }));

  const withNames = (q) => q.populate('bakery', 'phone bakery.shopName bakery.location').populate('customer', 'name');
  app.get('/api/orders', auth(), h(async (req, res) => {
    res.json(await withNames(Order.find({ [req.user.role]: req.user.id }, '-cake.photo').sort('-createdAt').limit(100)).lean());
  }));
  // Sirf us order ka customer ya bakery hi dekh sakta hai
  const mine = async (req) => {
    const o = await Order.findOne({ _id: id(req.params.id), [req.user.role]: req.user.id });
    if (!o) throw new Bad('Order nahi mila', 404);
    return o;
  };
  const push = (o) => streams.get(o.id)?.forEach((res) => res.write('data: update\n\n'));

  app.get('/api/orders/:id', auth(), h(async (req, res) => res.json(await withNames(Order.findById((await mine(req)).id)).lean())));

  app.patch('/api/orders/:id/status', auth(), h(async (req, res) => {
    const o = await mine(req);
    const next = str(req.body.status, 'Status', 30);
    if (!FLOW[req.user.role][o.status]?.includes(next)) throw new Bad('Ye status change allowed nahi', 409);
    const set = { status: next };
    if (next === 'quoted') set.price = Math.round(num(req.body.price, 'Price', 100, 200000));
    if (next === 'out_for_delivery') set.rider = req.user.bakery.location;
    // status condition = do log ek saath change karein to sirf ek jeete
    const r = await Order.updateOne({ _id: o.id, status: o.status },
      { $set: set, $push: { history: { status: next, note: str(req.body.note, 'Note', 200, false), at: new Date() } } });
    if (!r.modifiedCount) throw new Bad('Order badal chuka hai, refresh karein', 409);
    push(o);
    res.json({ ok: true });
  }));

  app.post('/api/orders/:id/location', auth('bakery'), h(async (req, res) => {
    const o = await mine(req);
    if (o.status !== 'out_for_delivery') throw new Bad('Order delivery par nahi hai', 409);
    await Order.updateOne({ _id: o.id }, { rider: loc(req.body) });
    push(o);
    res.json({ ok: true });
  }));

  app.get('/api/orders/:id/stream', auth(), h(async (req, res) => {
    const o = await mine(req);
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
    res.write(': ok\n\n');
    if (!streams.has(o.id)) streams.set(o.id, new Set());
    streams.get(o.id).add(res);
    const beat = setInterval(() => res.write(': beat\n\n'), 25000);
    req.on('close', () => {
      clearInterval(beat);
      streams.get(o.id)?.delete(res);
      if (!streams.get(o.id)?.size) streams.delete(o.id);
    });
  }));

  app.post('/api/payment', (req, res) => res.status(503).json({ error: 'Online payment jald aa raha hai' }));

  app.use('/api', (req, res) => res.status(404).json({ error: 'Nahi mila' }));
  app.use((err, req, res, next) => {
    const code = err.code >= 400 && err.code < 600 ? err.code : err.status || 500;
    if (code >= 500) console.error(err);
    res.status(code).json({ error: code >= 500 ? 'Server error' : err.message });
  });
  return app;
};
