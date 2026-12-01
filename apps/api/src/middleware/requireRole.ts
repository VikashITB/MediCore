import type { NextFunction, Response } from 'express';
import { HttpError } from '../utils/errors.js';
import type { AppRequest, UserRole } from '../types.js';

export function requireRole(...roles: UserRole[]) {
  return (req: AppRequest, _res: Response, next: NextFunction): void => {
    if (!req.user || !roles.includes(req.user.role)) {
      next(new HttpError(403, 'FORBIDDEN', 'You do not have permission for this action'));
      return;
    }
    next();
  };
}
