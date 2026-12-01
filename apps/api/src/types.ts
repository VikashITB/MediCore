import type { Request } from 'express';

export type UserRole = 'admin' | 'doctor' | 'nurse' | 'receptionist' | 'lab_technician' | 'billing_staff' | 'patient';

export interface AuthUser {
  id: string;
  role: UserRole;
  email: string;
}

declare global {
  namespace Express {
    interface Request {
      id: string;
      user?: AuthUser;
    }
  }
}

export type AppRequest = Request;
