import express from 'express';
import { pool } from './db.js';
import { requestId } from './middleware/requestId.js';
import { errorHandler } from './middleware/errorHandler.js';
import { authRouter } from './routes/authRoutes.js';
import { patientRouter } from './routes/patientRoutes.js';
import { workflowRouter } from './routes/workflowRoutes.js';
import { config } from './config.js';
import { analyticsRouter } from './routes/analyticsRoutes.js';
import { interoperabilityRouter } from './routes/interoperabilityRoutes.js';

export const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '32kb' }));
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', config.WEB_ORIGIN);
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Request-ID');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,OPTIONS');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});
app.use(requestId);
app.get('/health', async (req, res, next) => {
  try { await pool.query('SELECT 1'); res.json({ status: 'ok', database: 'ok', requestId: req.id }); } catch (error) { next(error); }
});
app.use('/api/auth', authRouter);
app.use('/api/analytics', analyticsRouter);
app.use('/api/interoperability', interoperabilityRouter);
app.use('/api/patients', patientRouter);
app.use('/api', workflowRouter);
app.use(errorHandler);
