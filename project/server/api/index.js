// Vercel serverless entry for the Employee Management System backend.
// Boot failures are reported in the response so they can be seen without the dashboard.
const state = { app: null, bootError: null };

try {
  const express = require('express');
  const cors = require('cors');
  const mongoose = require('mongoose');
  const mountRoutes = require('../routes');

  const app = express();
  app.use(express.json());
  app.use(cors());
  app.options('*', cors());
  app.get('/api/v1/health', (req, res) => res.status(200).json({ status: 'ok', node: process.version }));

  mountRoutes(app);

  state.mongoose = mongoose;
  state.app = app;
} catch (e) {
  state.bootError = e;
}

let connectionPromise = global.__mongoConnectionPromise || null;

async function connect() {
  const mongoose = state.mongoose;
  if (mongoose.connection.readyState === 1) return;
  if (!process.env.DB_URI) throw new Error('DB_URI is not set');
  if (!connectionPromise) {
    connectionPromise = mongoose.connect(process.env.DB_URI, { serverSelectionTimeoutMS: 10000 });
    global.__mongoConnectionPromise = connectionPromise;
  }
  await connectionPromise;
}

module.exports = async (req, res) => {
  if (req.url && req.url.split('?')[0].endsWith('/health')) {
    return res.status(200).json({ status: 'ok', node: process.version, dbConfigured: !!process.env.DB_URI });
  }
  if (state.bootError) {
    return res.status(500).json({
      boot: String((state.bootError && state.bootError.stack) || state.bootError).slice(0, 800),
      node: process.version,
    });
  }
  try {
    await connect();
  } catch (err) {
    return res.status(500).json({ error: 'database connection failed', detail: String(err.message).slice(0, 200), node: process.version });
  }
  return state.app(req, res);
};
