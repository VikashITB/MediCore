import { randomUUID } from 'node:crypto';
import type { NextFunction, Response } from 'express';
import type { AppRequest } from '../types.js';

export function requestId(req: AppRequest, res: Response, next: NextFunction): void {
  const supplied = req.header('x-request-id');
  const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  req.id = supplied && uuidPattern.test(supplied) ? supplied : randomUUID();
  res.setHeader('x-request-id', req.id);
  next();
}
