import { z } from 'zod';
import 'dotenv/config';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z.string().url().default('postgresql://medicore:medicore@localhost:5433/medicore'),
  JWT_ACCESS_SECRET: z.string().min(32),
  JWT_ISSUER: z.string().default('medicore-api'),
  JWT_AUDIENCE: z.string().default('medicore-web'),
  ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().int().positive().default(900),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(30),
  WEB_ORIGIN: z.string().url().default('http://localhost:3000'),
  ANALYTICS_BASE_URL: z.string().url().default('http://localhost:8000'),
  ANALYTICS_API_KEY: z.string().min(20).default('demo-analytics-key-change-me'),
  ANALYTICS_TIMEOUT_MS: z.coerce.number().int().positive().max(30000).default(5000),
  FHIR_BASE_URL: z.string().url().default('http://localhost:4100'),
  FHIR_TIMEOUT_MS: z.coerce.number().int().positive().max(30000).default(5000),
  FHIR_MAX_RETRIES: z.coerce.number().int().min(0).max(3).default(2),
});

export const config = schema.parse({
  ...process.env,
  JWT_ACCESS_SECRET: process.env.JWT_ACCESS_SECRET ?? (process.env.NODE_ENV === 'production' ? undefined : 'development-only-secret-change-me-please-123456'),
});
