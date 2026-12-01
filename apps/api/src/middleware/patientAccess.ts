import type { NextFunction, Response } from 'express';
import { pool } from '../db.js';
import { recordAudit } from '../services/auditService.js';
import { HttpError } from '../utils/errors.js';
import type { AppRequest } from '../types.js';

export function authorizePatientRecord(clinical: boolean) {
  return async (req: AppRequest, _res: Response, next: NextFunction): Promise<void> => {
    try {
      const patientId = String(req.params.patientId);
      const user = req.user;
      if (!user) return next(new HttpError(401, 'UNAUTHENTICATED', 'Authentication is required'));
      const patient = await pool.query('SELECT id, user_id FROM patients WHERE id = $1', [patientId]);
      if (!patient.rowCount) return next(new HttpError(404, 'PATIENT_NOT_FOUND', 'Patient record not found'));
      let allowed = false;
      if (user.role === 'patient') allowed = patient.rows[0].user_id === user.id;
      if (!clinical && ['admin', 'receptionist'].includes(user.role)) allowed = true;
      if (['doctor', 'nurse'].includes(user.role)) {
        const assignment = await pool.query(
          `SELECT 1 FROM care_assignments ca JOIN providers p ON p.id = ca.provider_id
           WHERE ca.patient_id = $1 AND ca.active = true AND p.user_id = $2
           AND ($3 = false OR ca.assignment_type IN ('primary', 'consulting', 'nursing')) LIMIT 1`,
          [patientId, user.id, clinical],
        );
        allowed = Boolean(assignment.rowCount);
      }
      if (clinical && user.role === 'patient') allowed = patient.rows[0].user_id === user.id;
      if (!allowed) {
        await recordAudit({ actorUserId: user.id, action: 'UNAUTHORIZED_PATIENT_ACCESS', entityType: 'patient', entityId: patientId, requestId: req.id });
        return next(new HttpError(404, 'PATIENT_NOT_FOUND', 'Patient record not found'));
      }
      next();
    } catch (error) { next(error); }
  };
}

export function requireConsent(consentType: string) {
  return async (req: AppRequest, _res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await pool.query(
        `SELECT 1 FROM consents WHERE patient_id = $1 AND consent_type = $2 AND status = 'granted' AND revoked_at IS NULL LIMIT 1`,
        [String(req.params.patientId), consentType],
      );
      if (!result.rowCount) {
        await recordAudit({ actorUserId: req.user?.id, action: 'CONSENT_DENIED', entityType: 'patient', entityId: String(req.params.patientId), requestId: req.id });
        next(new HttpError(403, 'CONSENT_REQUIRED', 'Required patient consent is not available'));
        return;
      }
      next();
    } catch (error) { next(error); }
  };
}
