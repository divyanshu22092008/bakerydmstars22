/* helpers, router, home, login/register */
const $ = (s, el = document) => el.querySelector(s);
const app = $('#app');
let me = null, cleanup = [];

// User ka likha har text esc() se guzarta hai (XSS se bachav)
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const toast = (msg) => { const t = $('#toast'); t.textContent = msg; t.className = 'show'; clearTimeout(t.t); t.t = setTimeout(() => (t.className = ''), 3500); };
async function api(url, body, method = body ? 'POST' : 'GET') {
  const r = await fetch('/api' + url, { method, headers: body && { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || 'Kuch galat ho gaya');
  return data;
}
const go = (hash) => (location.hash === hash ? render() : (location.hash = hash));
const opts = (list, sel) => list.map((x) => `<option ${x == sel ? 'selected' : ''}>${esc(x)}</option>`).join('');
const field = (label, name, attrs = '') => `<label>${label}<input name="${name}" ${attrs}></label>`;
function onSubmit(form, fn) {
  form.onsubmit = async (e) => {
    e.preventDefault();
    const btn = $('button[type=submit]', form);
    btn.disabled = true;
    try { await fn(Object.fromEntries(new FormData(form))); } catch (err) { toast(err.message); }
    btn.disabled = false;
  };
}
// Photo ko chhota karke data URL banata hai
async function shrink(file) {
  if (!file?.size) return '';
  const img = await createImageBitmap(file);
  const k = Math.min(1, 800 / Math.max(img.width, img.height));
  const c = Object.assign(document.createElement('canvas'), { width: img.width * k, height: img.height * k });
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.75);
}

/* ---------- map ---------- */
const DEFAULT_LOC = { lat: 28.6139, lng: 77.209 };
function makeMap(el, center = DEFAULT_LOC, zoom = 12) {
  const map = L.map(el, { zoomAnimation: false }).setView([center.lat, center.lng], zoom);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap' }).addTo(map);
  cleanup.push(() => map.remove());
  return map;
}
const pin = (p, emoji, map) => L.marker([p.lat, p.lng], { icon: L.divIcon({ html: emoji, className: 'pin', iconSize: [34, 34] }) }).addTo(map);
function locationPicker(el, onPick) {
  const map = makeMap(el);
  let marker;
  const set = (p) => { if (marker) marker.remove(); marker = pin(p, '📍', map); onPick({ lat: p.lat, lng: p.lng }); };
  map.on('click', (e) => set(e.latlng));
  const locate = () => navigator.geolocation?.getCurrentPosition(
    (g) => { const p = { lat: g.coords.latitude, lng: g.coords.longitude }; map.setView([p.lat, p.lng], 15); set(p); },
    () => toast('Location nahi mili, map par tap karein'));
  return { map, locate, set };
}

/* ---------- cake preview (SVG) ---------- */
function cakeSVG({ color = '#f7a8c4', accent = '#ffffff', shape = 'Round', tiers = 1, toppings = [], message = '' } = {}) {
  const safe = (c, d) => (/^#[0-9a-f]{6}$/i.test(c) ? c : d);
  color = safe(color, '#f7a8c4'); accent = safe(accent, '#ffffff');
  const rx = shape === 'Square' ? 3 : shape === 'Heart' ? 26 : 12;
  let s = '<ellipse cx="100" cy="172" rx="92" ry="9" fill="#d9c3b0"/>', y = 170, w = 160, top = 0;
  const h = tiers > 2 ? 34 : tiers > 1 ? 42 : 60;
  for (let i = 0; i < tiers; i++, w -= 38) {
    y -= h; top = w;
    const x = 100 - w / 2;
    s += `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${color}" stroke="#0002"/>
      <path d="M${x} ${y + 9}${' q7 14 14 0 t14 0'.repeat(Math.floor(w / 28))}" fill="none" stroke="${accent}" stroke-width="7" stroke-linecap="round"/>`;
  }
  const spots = [-0.32, -0.16, 0, 0.16, 0.32].map((f) => 100 + f * top);
  const icons = { Cherries: '🍒', Strawberries: '🍓', Flowers: '🌸', Candles: '🕯️' };
  toppings.filter((t) => icons[t]).forEach((t, row) => spots.forEach((x, i) => {
    if (i % 2 === row % 2) s += `<text x="${x}" y="${y - 1 - row * 3}" font-size="17" text-anchor="middle">${icons[t]}</text>`;
  }));
  if (toppings.includes('Sprinkles') || toppings.includes('Choco chips')) {
    for (let i = 0; i < 22; i++) s += `<circle cx="${100 - top / 2 + 8 + ((i * 37) % (top - 16))}" cy="${y + 20 + ((i * 13) % (h - 24 || 8))}" r="2.3" fill="${toppings.includes('Choco chips') && i % 2 ? '#4a2a18' : ['#ff5d8f', '#3ec6e0', '#ffd23f'][i % 3]}"/>`;
  }
  if (shape === 'Heart') s += `<text x="100" y="${y - 14}" font-size="22" text-anchor="middle" fill="${accent}" stroke="#d6336c">♥</text>`;
  if (message) s += `<text x="100" y="${170 - h / 2 + 8}" font-size="11" font-weight="700" text-anchor="middle" fill="#fff" stroke="#4a2a18" stroke-width="2.5" paint-order="stroke">${esc(message)}</text>`;
  return `<svg class="cake" viewBox="0 0 200 184" role="img" aria-label="Cake preview">${s}</svg>`;
}

/* ---------- pages ---------- */
function home() {
  app.innerHTML = `
  <section class="hero">
    <div>
      <h1>Every Celebration Deserves a <span>DM Stars</span> Cake.</h1>
      <p>Apne paas ki partner bakery se cake chuno ya khud design karo, aur ghar tak live track karo.</p>
      <div class="row"><a class="btn" href="#/customise">🎨 Apna cake banao</a><a class="btn alt" href="#/designs">🍰 Designs dekho</a></div>
      <p><a href="#/register/bakery">🏪 Bakery owner ho? Partner baniye →</a></p>
    </div>
    ${cakeSVG({ tiers: 3, toppings: ['Cherries', 'Candles'], message: 'DM Stars' })}
  </section>
  <h2>👋 Naye ho? Bas 4 step</h2>
  <ol class="steps">
    ${[['🔍', 'Chuno', 'Design ya flavour pasand karo'], ['🎨', 'Customise', 'Size, rang, topping, message'], ['📍', 'Order', 'Map par delivery location lagao'], ['🛵', 'Track', 'Baking se delivery tak dekho']]
      .map(([i, t, d], n) => `<li><span>${i}</span><b>${n + 1}. ${t}</b><small>${d}</small></li>`).join('')}
  </ol>
  <h2>Theme cakes</h2>
  <div class="chips">${OPTIONS.themes.map((t, i) => `<a class="chip big" href="#/designs/${t}">${['🎂', '💍', '💞', '🧸', '🪔', '💼'][i]} ${t}</a>`).join('')}</div>
  <h2>Flavours</h2>
  <div class="chips">${OPTIONS.flavours.map((f) => `<a class="chip" href="#/customise/flavour/${encodeURIComponent(f)}">${f}</a>`).join('')}</div>`;
}

function loginPage(role = 'customer') {
  const bakery = role === 'bakery';
  app.innerHTML = `<form class="card narrow">
    <div class="tabs"><a class="${bakery ? '' : 'on'}" href="#/login">🎂 Customer</a><a class="${bakery ? 'on' : ''}" href="#/login/bakery">🏪 Bakery Owner</a></div>
    <h2>Login</h2>
    ${field('Email', 'email', 'type="email" required autocomplete="email"')}
    ${field('Password', 'password', 'type="password" required autocomplete="current-password"')}
    <button class="btn" type="submit">Login</button>
    <p>Naya account? <a href="#/register/${role}">Register karein →</a></p>
  </form>`;
  onSubmit($('form'), async (d) => { me = await api('/login', { ...d, role }); go(bakery ? '#/dashboard' : '#/'); });
}

function registerPage(role = 'customer') {
  const bakery = role === 'bakery';
  let location_;
  app.innerHTML = `<form class="card ${bakery ? '' : 'narrow'}">
    <div class="tabs"><a class="${bakery ? '' : 'on'}" href="#/register">🎂 Customer</a><a class="${bakery ? 'on' : ''}" href="#/register/bakery">🏪 Bakery Owner</a></div>
    <h2>${bakery ? 'Partner bakery register karein' : 'Account banayein'}</h2>
    <div class="${bakery ? 'grid2' : ''}">
      ${field(bakery ? 'Owner ka naam' : 'Aapka naam', 'name', 'required maxlength="60"')}
      ${field('Mobile', 'phone', 'required pattern="[6-9][0-9]{9}" inputmode="numeric" placeholder="10 digit"')}
      ${field('Email', 'email', 'type="email" required')}
      ${field('Password (8+, letter aur number)', 'password', 'type="password" required minlength="8" maxlength="72"')}
      ${bakery ? `
      ${field('Bakery ka naam', 'shopName', 'required maxlength="80"')}
      ${field('FSSAI number', 'fssai', 'required pattern="[0-9]{14}" placeholder="14 digit"')}
      ${field('GSTIN (optional)', 'gstin', 'pattern="[0-9A-Z]{15}"')}
      ${field('City', 'city', 'required')}
      ${field('Pincode', 'pincode', 'required pattern="[0-9]{6}"')}
      ${field('Delivery radius (km)', 'radiusKm', 'type="number" min="1" max="50" value="8" required')}
      ${field('Khulne ka time', 'openTime', 'type="time" value="09:00" required')}
      ${field('Band hone ka time', 'closeTime', 'type="time" value="21:00" required')}` : ''}
    </div>
    ${bakery ? `
      <label>Poora address<textarea name="address" required maxlength="250"></textarea></label>
      <label>Bakery ke baare me<textarea name="description" required maxlength="500"></textarea></label>
      ${field('Speciality (optional)', 'specialities', 'maxlength="200" placeholder="Eggless, wedding cakes..."')}
      <p class="hint">👇 Map par apni dukaan par tap karein <button type="button" class="btn alt sm" id="loc">📍 Meri location</button></p>
      <div id="map" class="map"></div>` : ''}
    <button class="btn" type="submit">Register</button>
    <p>Pehle se account hai? <a href="#/login/${role}">Login</a></p>
  </form>`;
  if (bakery) { const p = locationPicker($('#map'), (l) => (location_ = l)); $('#loc').onclick = p.locate; }
  onSubmit($('form'), async ({ name, phone, email, password, ...rest }) => {
    if (bakery && !location_) throw new Error('Map par bakery ki location lagayein');
    me = await api('/register', { role, name, phone, email, password, bakery: bakery ? { ...rest, location: location_ } : undefined });
    toast('Welcome to DM Stars! 🎉');
    go(bakery ? '#/dashboard' : '#/designs');
  });
}

/* ---------- router ---------- */
async function render() {
  cleanup.forEach((f) => f()); cleanup = [];
  const [page = '', a, b] = location.hash.slice(2).split('/').map(decodeURIComponent);
  const isBakery = me?.role === 'bakery';
  $('#nav').innerHTML = (isBakery
    ? '<a href="#/dashboard">📋 Orders</a><a href="#/mydesigns">🎨 Mere designs</a>'
    : '<a href="#/designs">Designs</a><a href="#/customise">Customise</a><a href="#/bakeries">Bakeries</a>' + (me ? '<a href="#/orders">My orders</a>' : ''))
    + (me ? '<button id="out" class="btn sm">Logout</button>' : '<a class="btn sm" href="#/login">Login</a>');
  if (me) $('#out').onclick = async () => { await api('/logout', {}); me = null; go('#/'); };

  const needs = { orders: 'customer', dashboard: 'bakery', mydesigns: 'bakery', order: 'any' }[page];
  if (needs && (!me || (needs !== 'any' && me.role !== needs))) return loginPage(needs === 'bakery' ? 'bakery' : 'customer');

  const routes = {
    '': home, login: () => loginPage(a), register: () => registerPage(a),
    designs: () => designsPage(a), bakeries: bakeriesPage, customise: () => customisePage(a, b),
    orders: ordersPage, order: () => trackPage(a), dashboard: ordersPage, mydesigns: myDesignsPage,
  };
  window.scrollTo(0, 0);
  try { await (routes[page] || home)(); } catch (e) { toast(e.message); }
}
window.addEventListener('hashchange', render);
window.addEventListener('DOMContentLoaded', async () => { me = await api('/me').catch(() => null); render(); });
