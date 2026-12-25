// End-to-end API test: npm test
const test = require('node:test');
const assert = require('node:assert');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const createApp = require('../create-app');
const seed = require('../seed');

test('order se delivery tak + security checks', { timeout: 300000 }, async (t) => {
  process.env.JWT_SECRET = 'test-secret';
  const db = process.env.TEST_MONGODB_URI ? null : await MongoMemoryServer.create();
  await mongoose.connect(process.env.TEST_MONGODB_URI || db.getUri('test'));
  await mongoose.connection.dropDatabase();
  await mongoose.syncIndexes();
  await seed();
  const server = createApp().listen(0);
  t.after(async () => { server.closeAllConnections(); server.close(); await mongoose.disconnect(); await db?.stop(); });
  const base = `http://localhost:${server.address().port}/api`;

  const call = async (url, { body, cookie, method = body ? 'POST' : 'GET', headers = {} } = {}) => {
    const r = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', ...(cookie && { cookie }), ...headers }, body: body && JSON.stringify(body) });
    return { status: r.status, data: await r.json(), cookie: r.headers.get('set-cookie')?.split(';')[0], raw: r.headers.get('set-cookie') };
  };
  const login = (email, role) => call('/login', { body: { email, role, password: 'demo1234' } });

  const cust = await login('customer@demo.com', 'customer');
  const shop = await login('bakery1@demo.com', 'bakery');
  const other = await login('bakery2@demo.com', 'bakery');
  assert.match(cust.raw, /HttpOnly; SameSite=Strict/);
  assert.equal(cust.data.passwordHash, undefined);
  assert.equal((await call('/login', { body: { email: { $ne: '' }, role: 'customer', password: 'x' } })).status, 400);

  const designs = (await call('/designs?bakery=' + shop.data._id)).data;
  const order = {
    bakery: shop.data._id, design: designs[0]._id, address: 'A-1', phone: '9000000001', location: { lat: 28.63, lng: 77.22 },
    deliverAt: new Date(Date.now() + 864e5).toISOString(), price: 1,
    cake: { flavour: 'Vanilla', shape: 'Round', weight: 2, tiers: 1, color: '#ffffff', accent: '#000000', toppings: ['Cherries', 'bad'] },
  };
  const placed = await call('/orders', { body: order, cookie: cust.cookie });
  assert.equal(placed.status, 200);
  assert.equal(placed.data.price, designs[0].pricePerKg * 2, 'price server se aata hai');
  const path = '/orders/' + placed.data._id;

  assert.equal((await call(path, { cookie: other.cookie })).status, 404, 'dusri bakery order nahi dekh sakti');
  assert.equal((await call(path)).status, 401);
  const set = (status, who, extra, url = path) => call(url + '/status', { method: 'PATCH', cookie: who.cookie, body: { status, ...extra } });
  assert.equal((await set('delivered', shop)).status, 409);
  assert.equal((await set('accepted', cust)).status, 409);
  assert.equal((await call(path + '/location', { cookie: shop.cookie, body: { lat: 1, lng: 1 } })).status, 409);
  for (const s of ['accepted', 'baking', 'decorating', 'packed', 'out_for_delivery']) assert.equal((await set(s, shop)).status, 200, s);
  assert.equal((await call(path + '/location', { cookie: shop.cookie, body: { lat: 28.62, lng: 77.21 } })).status, 200);
  assert.equal((await set('delivered', shop)).status, 200);
  assert.equal((await call(path, { cookie: cust.cookie })).data.history.length, 7);

  // custom cake: quote -> accept
  const custom = await call('/orders', { cookie: cust.cookie, body: { ...order, design: undefined } });
  assert.equal(custom.data.status, 'quote_requested');
  const cpath = '/orders/' + custom.data._id;
  assert.equal((await set('quoted', shop, { price: 1500 }, cpath)).status, 200);
  assert.equal((await set('accepted', cust, {}, cpath)).status, 200);

  // radius, CSRF, role, registration
  assert.equal((await call('/orders', { cookie: cust.cookie, body: { ...order, location: { lat: 19, lng: 72 } } })).status, 400);
  assert.equal((await call('/orders', { cookie: cust.cookie, body: order, headers: { origin: 'https://evil.example' } })).status, 403);
  assert.equal((await call('/designs', { cookie: cust.cookie, body: {} })).status, 403);
  const reg = { role: 'bakery', name: 'N', email: 'new@x.com', phone: '9876543210', password: 'abcd1234',
    bakery: { shopName: 'S', description: 'D', address: 'A', city: 'C', pincode: '110001', fssai: '12345678901234', openTime: '09:00', closeTime: '20:00', radiusKm: 5, location: { lat: 28, lng: 77 } } };
  assert.equal((await call('/register', { body: reg })).status, 200);
  assert.equal((await call('/register', { body: reg })).status, 409);
  const publicList = (await call('/bakeries')).data;
  assert.equal(publicList[0].email, undefined);
  assert.equal(publicList[0].passwordHash, undefined);
  assert.equal((await call('/payment', { body: {} })).status, 503);
});
