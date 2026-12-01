import type { NextFunction, Response } from 'express';
import { verifyAccessToken } from '../utils/tokens.js';
import { HttpError } from '../utils/errors.js';
import type { AppRequest } from '../types.js';

export function authenticate(req: AppRequest, _res: Response, next: NextFunction): void {
  const header = req.header('authorization');
  if (!header?.startsWith('Bearer ')) {
    next(new HttpError(401, 'UNAUTHENTICATED', 'Authentication is required'));
    return;
  }
  try {
    req.user = verifyAccessToken(header.slice(7));
    next();
  } catch {
    next(new HttpError(401, 'UNAUTHENTICATED', 'Authentication is required'));
  }
}
