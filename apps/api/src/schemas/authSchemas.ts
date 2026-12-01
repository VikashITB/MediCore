import { z } from 'zod';

export const loginSchema = z.object({ email: z.string().email().transform((value) => value.toLowerCase()), password: z.string().min(1).max(200) });
export const refreshSchema = z.object({ refreshToken: z.string().min(20).max(200) });
export const logoutSchema = z.object({ refreshToken: z.string().min(20).max(200).optional() });
export const patientParamsSchema = z.object({ patientId: z.string().uuid() });
