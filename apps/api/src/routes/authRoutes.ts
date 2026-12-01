import { Router } from 'express';
import { authenticate } from '../middleware/authenticate.js';
import { validateRequest } from '../middleware/validateRequest.js';
import { loginSchema, logoutSchema, refreshSchema } from '../schemas/authSchemas.js';
import * as auth from '../services/authService.js';
import type { AppRequest } from '../types.js';

export const authRouter = Router();

authRouter.post('/login', validateRequest(loginSchema), async (req: AppRequest, res, next) => {
  try { res.json(await auth.login(req.body.email, req.body.password, req.id)); } catch (error) { next(error); }
});
authRouter.post('/refresh', validateRequest(refreshSchema), async (req: AppRequest, res, next) => {
  try { res.json(await auth.refresh(req.body.refreshToken, req.id)); } catch (error) { next(error); }
});
authRouter.post('/logout', authenticate, validateRequest(logoutSchema), async (req: AppRequest, res, next) => {
  try { await auth.logout(req.body.refreshToken, req.user?.id, req.id); res.status(204).send(); } catch (error) { next(error); }
});
