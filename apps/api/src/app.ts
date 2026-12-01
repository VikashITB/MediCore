import express from 'express';
import { pool } from './db.js';
import { requestId } from './middleware/requestId.js';
import { errorHandler } from './middleware/errorHandler.js';
import { authRouter } from './routes/authRoutes.js';
import { patientRouter } from './routes/patientRoutes.js';
import { workflowRouter } from './routes/workflowRoutes.js';

export const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '32kb' }));
app.use(requestId);
app.get('/health', async (req, res, next) => {
  try { await pool.query('SELECT 1'); res.json({ status: 'ok', database: 'ok', requestId: req.id }); } catch (error) { next(error); }
});
app.use('/api/auth', authRouter);
app.use('/api/patients', patientRouter);
app.use('/api', workflowRouter);
app.use(errorHandler);
