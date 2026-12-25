require('dotenv').config({ quiet: true });
const crypto = require('crypto');
const mongoose = require('mongoose');
const createApp = require('./app');
const seed = require('./seed');

const app = createApp();
let dbPromise = null;

function connectDB(uri) {
  if (mongoose.connection.readyState === 1) return Promise.resolve();
  if (!dbPromise) {
    if (!uri) return Promise.reject(new Error('MONGODB_URI is not set'));
    dbPromise = mongoose.connect(uri, { serverSelectionTimeoutMS: 8000 }).catch((err) => {
      dbPromise = null;
      throw err;
    });
  }
  return dbPromise;
}

const handler = async (req, res) => {
  if (req.url && req.url.startsWith('/api')) {
    try {
      await connectDB(process.env.MONGODB_URI);
    } catch (err) {
      console.error('MongoDB connection error:', err.message);
      return res.status(500).json({ error: 'Database connection failed' });
    }
  }
  return app(req, res);
};

if (!process.env.VERCEL && require.main === module) {
  (async () => {
    const demo = process.argv.includes('--demo');
    let uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/dmstars';
    if (demo) {
      const { MongoMemoryServer } = require('mongodb-memory-server');
      uri = (await MongoMemoryServer.create()).getUri('dmstars');
    }
    if (!process.env.JWT_SECRET) {
      if (process.env.NODE_ENV === 'production') throw new Error('JWT_SECRET set karo');
      process.env.JWT_SECRET = crypto.randomBytes(32).toString('hex');
    }
    await connectDB(uri);
    if (demo) await seed();
    const port = process.env.PORT || 3000;
    app.listen(port, () => console.log(`DM Stars: http://localhost:${port}${demo ? '  (demo mode)' : ''}`));
  })().catch((e) => { console.error(e.message); process.exit(1); });
}

module.exports = handler;
