const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const mountRoutes = require('../routes');

const app = express();
app.use(express.json());
app.use(cors());
app.options('*', cors());

app.get('/api/v1/health', (req, res) => res.status(200).json({ status: 'ok' }));

mountRoutes(app);

// Keep one Mongo connection across warm serverless invocations.
let connectionPromise = global.__mongoConnectionPromise || null;

async function connect() {
  if (mongoose.connection.readyState === 1) return;
  if (!process.env.DB_URI) throw new Error('DB_URI is not set');
  if (!connectionPromise) {
    connectionPromise = mongoose.connect(process.env.DB_URI, {
      serverSelectionTimeoutMS: 10000,
    });
    global.__mongoConnectionPromise = connectionPromise;
  }
  await connectionPromise;
}

module.exports = async (req, res) => {
  try {
    await connect();
  } catch (err) {
    console.error('DB connection failed:', err.message);
    return res.status(500).json({ error: 'database connection failed' });
  }
  return app(req, res);
};
