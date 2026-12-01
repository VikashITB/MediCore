import { Router } from 'express';
import { pool } from '../db.js';
import { authenticate } from '../middleware/authenticate.js';
import { authorizePatientRecord, requireConsent } from '../middleware/patientAccess.js';
import { validateRequest } from '../middleware/validateRequest.js';
import { patientParamsSchema } from '../schemas/authSchemas.js';
import type { AppRequest } from '../types.js';

export const patientRouter = Router();
patientRouter.use(authenticate);

patientRouter.get('/:patientId', validateRequest(patientParamsSchema, 'params'), authorizePatientRecord(false), async (req: AppRequest, res, next) => {
  try {
    const result = await pool.query(
      `SELECT id, medical_record_number, first_name, last_name, date_of_birth, sex, phone, email, address,
              emergency_contact_name, emergency_contact_phone, created_at, updated_at
       FROM patients WHERE id = $1`, [req.params.patientId],
    );
    if (!result.rowCount) return res.status(404).json({ error: { code: 'PATIENT_NOT_FOUND', message: 'Patient record not found', requestId: req.id } });
    res.json({ patient: result.rows[0] });
  } catch (error) { next(error); }
});

patientRouter.get('/:patientId/clinical', validateRequest(patientParamsSchema, 'params'), authorizePatientRecord(true), requireConsent('treatment'), async (req: AppRequest, res, next) => {
  try {
    const [encounters, prescriptions, diagnoses] = await Promise.all([
      pool.query('SELECT id, provider_id, status, started_at, ended_at, clinical_summary FROM encounters WHERE patient_id = $1 ORDER BY started_at DESC', [req.params.patientId]),
      pool.query('SELECT id, provider_id, medication_name, dose, route, frequency, status, start_date, end_date, instructions FROM prescriptions WHERE patient_id = $1 ORDER BY start_date DESC', [req.params.patientId]),
      pool.query('SELECT d.id, d.encounter_id, d.code, d.description, d.is_primary FROM diagnoses d JOIN encounters e ON e.id = d.encounter_id WHERE e.patient_id = $1 ORDER BY d.created_at DESC', [req.params.patientId]),
    ]);
    res.json({ encounters: encounters.rows, prescriptions: prescriptions.rows, diagnoses: diagnoses.rows });
  } catch (error) { next(error); }
});
