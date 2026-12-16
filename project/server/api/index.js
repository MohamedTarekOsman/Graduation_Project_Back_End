const {performance} = require('node:perf_hooks');
const bootStart=performance.now();
const express=require('express');
const cors=require('cors');
const mongoose=require('mongoose');
const mountRoutes=require('../routes');

const app = express();
app.use(cors({maxAge:600}));
app.use((req,res,next) => {
  res.set('Timing-Allow-Origin','https://graduation-project-front-end.vercel.app');
  next();
});
app.use(express.json());
let connection = null;
let firstRequest = true;
const bootMs = () => Math.round(performance.now() - bootStart);
function mongo() {
  if (mongoose.connection.readyState === 1) return Promise.resolve();
  if (!connection) {
    connection = mongoose.connect(process.env.DB_URI, {serverSelectionTimeoutMS:10000}).finally(() => { connection = null; });
  }
  return connection;
}
const loadedIn = bootMs();
app.get('/api/v1/health', (req,res) => res.json({status:'ok',dbConfigured:!!process.env.DB_URI}));
app.use('/api/v1', async (req,res,next) => {
  const cold = firstRequest;
  firstRequest = false;
  const wasConnected = mongoose.connection.readyState === 1;
  const start = performance.now();
  try {
    await mongo();
    res.set('Server-Timing', `db_connect;dur=${(performance.now()-start).toFixed(1)};desc="${wasConnected ? 'reused' : 'initial'}"${cold ? `, boot;dur=${loadedIn}` : ''}`);
    next();
  } catch (error) {
    console.error('MongoDB connection unavailable:',error.name);
    res.status(503).json({error:'Database connection unavailable'});
  }
});
mountRoutes(app);
app.use((err,req,res,next) => {
  if (res.headersSent) return next(err);
  if (err.code === 11000) return res.status(409).json({error:'This code or username is already in use'});
  if (['CastError','ValidationError'].includes(err.name)) return res.status(400).json({error:'Invalid data'});
  if (err.status >= 400 && err.status < 500) return res.status(err.status).json({error:'Invalid request'});
  console.error('Unexpected API error:',err.name);
  res.status(500).json({error:'Unexpected server error'});
});
module.exports=app;
