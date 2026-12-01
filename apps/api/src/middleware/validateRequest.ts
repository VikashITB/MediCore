import type { NextFunction, Response } from 'express';
import type { ZodTypeAny } from 'zod';
import { HttpError } from '../utils/errors.js';
import type { AppRequest } from '../types.js';

export function validateRequest(schema: ZodTypeAny, source: 'body' | 'params' | 'query' = 'body') {
  return (req: AppRequest, _res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req[source]);
    if (!result.success) {
      next(new HttpError(400, 'VALIDATION_ERROR', 'Request input is invalid'));
      return;
    }
    req[source] = result.data;
    next();
  };
}
