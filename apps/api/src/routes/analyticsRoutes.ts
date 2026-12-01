import { Router } from 'express';
import { authenticate } from '../middleware/authenticate.js';
import { config } from '../config.js';

export const analyticsRouter = Router();
analyticsRouter.use(authenticate);

analyticsRouter.post('/appointment-utilization', async (req, res, next) => {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), config.ANALYTICS_TIMEOUT_MS);
  try {
    const response = await fetch(`${config.ANALYTICS_BASE_URL}/api/analytics/appointment-utilization`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'X-API-Key': config.ANALYTICS_API_KEY },
      body: JSON.stringify(req.body), signal: controller.signal,
    });
    const body = await response.json().catch(() => ({ error: { message: 'Analytics service returned invalid JSON' } }));
    if (!response.ok) return res.status(response.status === 401 ? 502 : response.status).json({ error: { code: 'ANALYTICS_ERROR', message: 'Analytics service rejected the request' } });
    return res.json(body);
  } catch (error) {
    return next(new Error(error instanceof Error && error.name === 'AbortError' ? 'Analytics service timed out' : 'Analytics service is unavailable'));
  } finally { clearTimeout(timeout); }
});
