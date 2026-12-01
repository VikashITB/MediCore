import type { ErrorRequestHandler } from 'express';
import { HttpError } from '../utils/errors.js';
import type { AppRequest } from '../types.js';
import { logger } from '../logger.js';

export const errorHandler: ErrorRequestHandler = (error, req: AppRequest, res, _next) => {
  const status = error instanceof HttpError ? error.status : 500;
  const code = error instanceof HttpError ? error.code : 'INTERNAL_ERROR';
  const message = error instanceof HttpError ? error.message : 'An unexpected error occurred';
  if (status >= 500) logger.error({ requestId: req.id, err: error }, 'request failed');
  res.status(status).json({ error: { code, message, requestId: req.id } });
};
