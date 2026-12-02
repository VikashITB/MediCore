import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../db.js';
import { authenticate } from '../middleware/authenticate.js';
import { requireRole } from '../middleware/requireRole.js';
import { validateRequest } from '../middleware/validateRequest.js';
import { authorizePatientRecord, requireConsent } from '../middleware/patientAccess.js';
import { recordAudit } from '../services/auditService.js';
import { notifyAppointmentEvent } from '../services/notificationService.js';
import { HttpError } from '../utils/errors.js';
import type { AppRequest, AuthUser } from '../types.js';
import {
  appointmentCreateSchema, appointmentListSchema, appointmentParamsSchema, statusSchema,
  encounterCreateSchema, encounterParamsSchema, encounterStatusSchema, encounterNotesSchema,
  prescriptionCreateSchema, prescriptionListSchema, prescriptionParamsSchema,
  labOrderCreateSchema, labOrderListSchema, labOrderParamsSchema, labStatusSchema, labResultSchema,
  waitlistCreateSchema, waitlistListSchema, waitlistParamsSchema,
} from '../schemas/workflowSchemas.js';

export const workflowRouter = Router();
workflowRouter.use(authenticate);

const notFound = () => new HttpError(404, 'NOT_FOUND', 'Requested record was not found');
const conflict = (message: string) => new HttpError(409, 'WORKFLOW_CONFLICT', message);

export async function appointmentFor(id: string, user: AuthUser) {
  const result = await pool.query(
    `SELECT a.*, p.user_id AS patient_user_id, pr.user_id AS provider_user_id
     FROM appointments a JOIN patients p ON p.id = a.patient_id
     JOIN providers pr ON pr.id = a.provider_id JOIN users pu ON pu.id = pr.user_id
     WHERE a.id = $1`, [id],
  );
  const row = result.rows[0];
  if (!row) throw notFound();
  let allowed = ['admin', 'receptionist'].includes(user.role) || row.patient_user_id === user.id || row.provider_user_id === user.id;
  if (['doctor', 'nurse'].includes(user.role)) {
    const assigned = await pool.query(`SELECT 1 FROM care_assignments ca JOIN providers p ON p.id = ca.provider_id WHERE ca.patient_id = $1 AND ca.active AND p.user_id = $2`, [row.patient_id, user.id]);
    allowed = allowed || Boolean(assigned.rowCount);
  }
  if (!allowed) throw notFound();
  return row;
}

export async function canManagePatient(user: AuthUser, patientId: string): Promise<boolean> {
  const patient = await pool.query('SELECT user_id FROM patients WHERE id = $1', [patientId]);
  if (!patient.rowCount) return false;
  if (['admin', 'receptionist'].includes(user.role)) return true;
  if (patient.rows[0].user_id === user.id) return true;
  if (['doctor', 'nurse'].includes(user.role)) {
    const assigned = await pool.query(`SELECT 1 FROM care_assignments ca JOIN providers p ON p.id = ca.provider_id WHERE ca.patient_id = $1 AND ca.active AND p.user_id = $2`, [patientId, user.id]);
    return Boolean(assigned.rowCount);
  }
  return false;
}

workflowRouter.post('/appointments', requireRole('admin', 'receptionist', 'doctor', 'nurse', 'patient'), validateRequest(appointmentCreateSchema), async (req: AppRequest, res, next) => {
  const body = req.body as z.infer<typeof appointmentCreateSchema>;
  try {
    const starts = new Date(body.startsAt); const ends = new Date(body.endsAt);
    if (ends <= starts || ends.getTime() - starts.getTime() > 24 * 60 * 60 * 1000) throw new HttpError(400, 'INVALID_APPOINTMENT_TIME', 'Appointment time range is invalid');
    if (!(await canManagePatient(req.user!, body.patientId))) throw notFound();
    const provider = await pool.query(
      `SELECT p.id, p.department_id FROM providers p JOIN users u ON u.id = p.user_id WHERE p.id = $1 AND u.active`, [body.providerId]);
    if (!provider.rowCount || provider.rows[0].department_id !== body.departmentId) throw notFound();
    const availability = await pool.query(
      `SELECT 1 FROM provider_availability WHERE provider_id = $1 AND day_of_week = EXTRACT(DOW FROM $2::timestamptz AT TIME ZONE 'UTC')
       AND start_time <= ($2::timestamptz AT TIME ZONE 'UTC')::time AND end_time >= ($3::timestamptz AT TIME ZONE 'UTC')::time
       AND valid_from <= ($2::timestamptz AT TIME ZONE 'UTC')::date AND (valid_to IS NULL OR valid_to >= ($2::timestamptz AT TIME ZONE 'UTC')::date)`, [body.providerId, body.startsAt, body.endsAt]);
    const hasAvailability = await pool.query('SELECT 1 FROM provider_availability WHERE provider_id = $1 LIMIT 1', [body.providerId]);
    if (hasAvailability.rowCount && !availability.rowCount) throw new HttpError(409, 'OUTSIDE_AVAILABILITY', 'Appointment is outside provider availability');
    const result = await pool.query(
      `INSERT INTO appointments (patient_id, provider_id, department_id, booked_by, reason, starts_at, ends_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
      [body.patientId, body.providerId, body.departmentId, req.user!.id, body.reason, body.startsAt, body.endsAt],
    );
    await recordAudit({ actorUserId: req.user!.id, action: 'APPOINTMENT_CREATED', entityType: 'appointment', entityId: result.rows[0].id, requestId: req.id });
    try { const contact = await pool.query('SELECT email AS patient_email, phone AS patient_phone FROM patients WHERE id = $1', [result.rows[0].patient_id]); const notifications = await notifyAppointmentEvent({ ...result.rows[0], ...contact.rows[0] }, 'appointment.booked'); for (const notification of notifications) await recordAudit({ actorUserId: req.user!.id, action: `SANDBOX_NOTIFICATION_${notification.status.toUpperCase()}`, entityType: 'appointment', entityId: result.rows[0].id, requestId: req.id, metadata: { channel: notification.channel, status: notification.status, sandbox: true } }); } catch { /* sandbox delivery must not invalidate a booked appointment */ }
    res.status(201).json({ appointment: result.rows[0] });
  } catch (error: any) {
    if (error?.code === '23P01') return next(new HttpError(409, 'APPOINTMENT_CONFLICT', 'Provider already has an appointment in this time range'));
    next(error);
  }
});

workflowRouter.get('/appointments', validateRequest(appointmentListSchema, 'query'), async (req: AppRequest, res, next) => {
  try {
    const q = req.query as any; const values: unknown[] = []; const clauses: string[] = [];
    if (req.user!.role === 'patient') { values.push(req.user!.id); clauses.push(`p.user_id = $${values.length}`); }
    else if (['doctor', 'nurse'].includes(req.user!.role)) { values.push(req.user!.id); clauses.push(`(pu.id = $${values.length} OR EXISTS (SELECT 1 FROM care_assignments ca JOIN providers cp ON cp.id = ca.provider_id WHERE ca.patient_id = a.patient_id AND ca.active AND cp.user_id = $${values.length}))`); }
    else if (['billing_staff', 'lab_technician'].includes(req.user!.role)) throw notFound();
    for (const [field, column] of [['providerId', 'a.provider_id'], ['patientId', 'a.patient_id'], ['status', 'a.status']] as const) if (q[field]) { values.push(q[field]); clauses.push(`${column} = $${values.length}`); }
    if (q.from) { values.push(q.from); clauses.push(`a.starts_at >= $${values.length}`); }
    if (q.to) { values.push(q.to); clauses.push(`a.ends_at <= $${values.length}`); }
    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const count = await pool.query(`SELECT count(*)::int AS total FROM appointments a JOIN patients p ON p.id = a.patient_id JOIN providers pr ON pr.id = a.provider_id JOIN users pu ON pu.id = pr.user_id ${where}`, values);
    const page = Number(q.page); const pageSize = Number(q.pageSize); values.push(pageSize, (page - 1) * pageSize);
    const rows = await pool.query(`SELECT a.* FROM appointments a JOIN patients p ON p.id = a.patient_id JOIN providers pr ON pr.id = a.provider_id JOIN users pu ON pu.id = pr.user_id ${where} ORDER BY a.starts_at DESC LIMIT $${values.length - 1} OFFSET $${values.length}`, values);
    res.json({ data: rows.rows, pagination: { page, pageSize, total: count.rows[0].total } });
  } catch (error) { next(error); }
});

workflowRouter.get('/appointments/:appointmentId', validateRequest(appointmentParamsSchema, 'params'), async (req: AppRequest, res, next) => {
  try { res.json({ appointment: await appointmentFor(String(req.params.appointmentId), req.user!) }); } catch (error) { next(error); }
});

workflowRouter.patch('/appointments/:appointmentId/cancel', validateRequest(appointmentParamsSchema, 'params'), async (req: AppRequest, res, next) => {
  try {
    const appointment = await appointmentFor(String(req.params.appointmentId), req.user!);
    if (appointment.status === 'completed') throw conflict('Completed appointments cannot be cancelled');
    if (appointment.status === 'cancelled') return res.json({ appointment });
    const result = await pool.query(`UPDATE appointments SET status = 'cancelled', updated_at = now() WHERE id = $1 RETURNING *`, [appointment.id]);
    await recordAudit({ actorUserId: req.user!.id, action: 'APPOINTMENT_CANCELLED', entityType: 'appointment', entityId: appointment.id, requestId: req.id });
    try { const contact = await pool.query('SELECT email AS patient_email, phone AS patient_phone FROM patients WHERE id = $1', [appointment.patient_id]); const notifications = await notifyAppointmentEvent({ ...appointment, ...contact.rows[0] }, 'appointment.cancelled'); for (const notification of notifications) await recordAudit({ actorUserId: req.user!.id, action: `SANDBOX_NOTIFICATION_${notification.status.toUpperCase()}`, entityType: 'appointment', entityId: appointment.id, requestId: req.id, metadata: { channel: notification.channel, status: notification.status, sandbox: true } }); } catch { /* sandbox delivery must not invalidate a cancellation */ }
    const nextEntry = await pool.query(`SELECT * FROM waitlist WHERE status = 'waiting' AND (provider_id = $1 OR department_id = $2) AND requested_from <= $3 AND requested_to >= $4 ORDER BY created_at LIMIT 1`, [appointment.provider_id, appointment.department_id, appointment.starts_at, appointment.ends_at]);
    if (nextEntry.rowCount) {
      await pool.query(`UPDATE waitlist SET status = 'offered' WHERE id = $1`, [nextEntry.rows[0].id]);
      await recordAudit({ actorUserId: req.user!.id, action: 'MOCK_WAITLIST_NOTIFICATION', entityType: 'waitlist', entityId: nextEntry.rows[0].id, requestId: req.id });
    }
    res.json({ appointment: result.rows[0], mockNotification: nextEntry.rowCount ? 'MOCK notification triggered' : null });
  } catch (error) { next(error); }
});

workflowRouter.patch('/appointments/:appointmentId/check-in', validateRequest(appointmentParamsSchema, 'params'), async (req: AppRequest, res, next) => {
  try {
    const appointment = await appointmentFor(String(req.params.appointmentId), req.user!);
    if (appointment.status !== 'scheduled') throw conflict(`Cannot check in an appointment from ${appointment.status}`);
    const result = await pool.query(`UPDATE appointments SET status = 'checked_in', updated_at = now() WHERE id = $1 RETURNING *`, [appointment.id]);
    await recordAudit({ actorUserId: req.user!.id, action: 'APPOINTMENT_CHECKED_IN', entityType: 'appointment', entityId: appointment.id, requestId: req.id });
    res.json({ appointment: result.rows[0] });
  } catch (error) { next(error); }
});

const appointmentTransitions: Record<string, string[]> = { scheduled: ['checked_in', 'cancelled'], checked_in: ['in_progress', 'cancelled'], in_progress: ['completed'], completed: [], cancelled: [] };
workflowRouter.patch('/appointments/:appointmentId/status', validateRequest(appointmentParamsSchema, 'params'), validateRequest(statusSchema), async (req: AppRequest, res, next) => {
  try {
    const appointment = await appointmentFor(String(req.params.appointmentId), req.user!); const nextStatus = (req.body as any).status;
    if (!appointmentTransitions[appointment.status]?.includes(nextStatus)) throw conflict(`Cannot transition appointment from ${appointment.status} to ${nextStatus}`);
    const result = await pool.query('UPDATE appointments SET status = $1, updated_at = now() WHERE id = $2 RETURNING *', [nextStatus, appointment.id]);
    await recordAudit({ actorUserId: req.user!.id, action: 'APPOINTMENT_STATUS_CHANGED', entityType: 'appointment', entityId: appointment.id, requestId: req.id });
    res.json({ appointment: result.rows[0] });
  } catch (error) { next(error); }
});

workflowRouter.get('/providers', async (_req, res, next) => {
  try { const result = await pool.query(`SELECT p.id, p.department_id, p.license_number, p.specialty, u.first_name, u.last_name FROM providers p JOIN users u ON u.id = p.user_id WHERE u.active ORDER BY u.last_name, u.first_name`); res.json({ providers: result.rows }); } catch (error) { next(error); }
});
workflowRouter.get('/providers/:providerId/availability', async (req, res, next) => {
  try { const result = await pool.query('SELECT * FROM provider_availability WHERE provider_id = $1 ORDER BY day_of_week, start_time', [req.params.providerId]); res.json({ timezone: 'UTC', availability: result.rows }); } catch (error) { next(error); }
});

export async function encounterAccess(id: string, user: AuthUser) {
  const result = await pool.query(`SELECT e.*, a.patient_id AS appointment_patient_id, p.user_id AS patient_user_id, pr.user_id AS provider_user_id FROM encounters e JOIN patients p ON p.id = e.patient_id JOIN providers pr ON pr.id = e.provider_id JOIN users pu ON pu.id = pr.user_id LEFT JOIN appointments a ON a.id = e.appointment_id WHERE e.id = $1`, [id]);
  const row = result.rows[0]; if (!row) throw notFound();
  const allowed = user.role === 'doctor' ? row.provider_user_id === user.id : user.role === 'nurse' ? Boolean((await pool.query('SELECT 1 FROM care_assignments WHERE patient_id = $1 AND active', [row.patient_id])).rowCount) : user.role === 'patient' ? row.patient_user_id === user.id : false;
  if (!allowed) throw notFound(); return row;
}

workflowRouter.post('/encounters', requireRole('doctor', 'nurse'), validateRequest(encounterCreateSchema), async (req: AppRequest, res, next) => {
  try {
    const appointment = await appointmentFor((req.body as any).appointmentId, req.user!);
    if (appointment.status !== 'checked_in' && appointment.status !== 'in_progress') throw conflict('Patient must be checked in before an encounter starts');
    if (req.user!.role === 'doctor' && appointment.provider_user_id !== req.user!.id) throw notFound();
    const consent = await pool.query(`SELECT 1 FROM consents WHERE patient_id = $1 AND consent_type = 'treatment' AND status = 'granted' AND revoked_at IS NULL`, [appointment.patient_id]);
    if (!consent.rowCount) throw new HttpError(403, 'CONSENT_REQUIRED', 'Required patient consent is not available');
    const provider = await pool.query('SELECT id FROM providers WHERE user_id = $1', [req.user!.id]);
    if (!provider.rowCount) throw notFound();
    const result = await pool.query(`INSERT INTO encounters (patient_id, provider_id, appointment_id, status, started_at) VALUES ($1, $2, $3, 'open', now()) RETURNING *`, [appointment.patient_id, provider.rows[0].id, appointment.id]);
    await pool.query(`UPDATE appointments SET status = 'in_progress', updated_at = now() WHERE id = $1`, [appointment.id]);
    await recordAudit({ actorUserId: req.user!.id, action: 'ENCOUNTER_CREATED', entityType: 'encounter', entityId: result.rows[0].id, requestId: req.id });
    res.status(201).json({ encounter: result.rows[0] });
  } catch (error) { next(error); }
});
workflowRouter.get('/encounters/:encounterId', validateRequest(encounterParamsSchema, 'params'), async (req: AppRequest, res, next) => {
  try { const row = await encounterAccess(String(req.params.encounterId), req.user!); const consent = await pool.query(`SELECT 1 FROM consents WHERE patient_id = $1 AND consent_type = 'treatment' AND status = 'granted' AND revoked_at IS NULL`, [row.patient_id]); if (!consent.rowCount) throw new HttpError(403, 'CONSENT_REQUIRED', 'Required patient consent is not available'); res.json({ encounter: row }); } catch (error) { next(error); }
});
workflowRouter.patch('/encounters/:encounterId/status', requireRole('doctor', 'nurse'), validateRequest(encounterParamsSchema, 'params'), validateRequest(encounterStatusSchema), async (req: AppRequest, res, next) => {
  try { const row = await encounterAccess(String(req.params.encounterId), req.user!); const nextStatus = (req.body as any).status; if (row.status === 'closed' || (row.status === 'cancelled' && nextStatus !== 'cancelled')) throw conflict('Invalid encounter status transition'); const result = await pool.query('UPDATE encounters SET status = $1::encounter_status, ended_at = CASE WHEN $1::encounter_status = \'closed\' THEN now() ELSE ended_at END, updated_at = now() WHERE id = $2 RETURNING *', [nextStatus, row.id]); await recordAudit({ actorUserId: req.user!.id, action: 'ENCOUNTER_STATUS_CHANGED', entityType: 'encounter', entityId: row.id, requestId: req.id }); res.json({ encounter: result.rows[0] }); } catch (error) { next(error); }
});
workflowRouter.patch('/encounters/:encounterId/notes', requireRole('doctor', 'nurse'), validateRequest(encounterParamsSchema, 'params'), validateRequest(encounterNotesSchema), async (req: AppRequest, res, next) => {
  try { const row = await encounterAccess(String(req.params.encounterId), req.user!); const result = await pool.query('UPDATE encounters SET clinical_summary = $1, updated_at = now() WHERE id = $2 RETURNING id, status, updated_at', [(req.body as any).clinicalSummary, row.id]); await recordAudit({ actorUserId: req.user!.id, action: 'CLINICAL_NOTE_UPDATED', entityType: 'encounter', entityId: row.id, requestId: req.id }); res.json({ encounter: result.rows[0] }); } catch (error) { next(error); }
});

async function clinicalEncounter(id: string, user: AuthUser) { const row = await encounterAccess(id, user); if (user.role !== 'doctor' && user.role !== 'nurse') throw notFound(); const consent = await pool.query(`SELECT 1 FROM consents WHERE patient_id = $1 AND consent_type = 'treatment' AND status = 'granted' AND revoked_at IS NULL`, [row.patient_id]); if (!consent.rowCount) throw new HttpError(403, 'CONSENT_REQUIRED', 'Required patient consent is not available'); return row; }

workflowRouter.post('/prescriptions', requireRole('doctor'), validateRequest(prescriptionCreateSchema), async (req: AppRequest, res, next) => {
  try { const b = req.body as any; const encounter = await clinicalEncounter(b.encounterId, req.user!); if (encounter.patient_id !== b.patientId || encounter.provider_user_id !== req.user!.id) throw notFound(); const provider = await pool.query('SELECT id FROM providers WHERE user_id = $1', [req.user!.id]); const result = await pool.query(`INSERT INTO prescriptions (encounter_id, patient_id, provider_id, medication_name, dose, route, frequency, start_date, end_date, instructions) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id, encounter_id, patient_id, provider_id, medication_name, dose, route, frequency, status, start_date, end_date, instructions`, [b.encounterId, b.patientId, provider.rows[0].id, b.medicationName, b.dose, b.route, b.frequency, b.startDate, b.endDate ?? null, b.instructions ?? null]); await recordAudit({ actorUserId: req.user!.id, action: 'PRESCRIPTION_CREATED', entityType: 'prescription', entityId: result.rows[0].id, requestId: req.id }); res.status(201).json({ prescription: result.rows[0] }); } catch (error) { next(error); }
});
workflowRouter.get('/prescriptions', validateRequest(prescriptionListSchema, 'query'), async (req: AppRequest, res, next) => {
  try { const q = req.query as any; if (!['doctor', 'nurse', 'patient'].includes(req.user!.role)) throw notFound(); const values: any[] = []; let where = ''; if (req.user!.role === 'patient') { values.push(req.user!.id); where = 'p.user_id = $1'; } else if (q.patientId) { if (!(await canManagePatient(req.user!, q.patientId))) throw notFound(); values.push(q.patientId); where = 'pr.patient_id = $1'; } const page = Number(q.page), size = Number(q.pageSize); values.push(size, (page - 1) * size); const result = await pool.query(`SELECT pr.id, pr.patient_id, pr.medication_name, pr.dose, pr.route, pr.frequency, pr.status, pr.start_date, pr.end_date FROM prescriptions pr JOIN patients p ON p.id = pr.patient_id ${where ? `WHERE ${where}` : ''} ORDER BY pr.start_date DESC LIMIT $${values.length - 1} OFFSET $${values.length}`, values); res.json({ data: result.rows, pagination: { page, pageSize: size } }); } catch (error) { next(error); }
});
workflowRouter.get('/prescriptions/:id', validateRequest(prescriptionParamsSchema, 'params'), async (req: AppRequest, res, next) => {
  try { const id = String(req.params.id); const result = await pool.query(`SELECT pr.* FROM prescriptions pr JOIN patients p ON p.id = pr.patient_id WHERE pr.id = $1`, [id]); if (!result.rowCount || !(await canManagePatient(req.user!, result.rows[0].patient_id)) || !['doctor', 'nurse', 'patient'].includes(req.user!.role)) throw notFound(); await recordAudit({ actorUserId: req.user!.id, action: 'PRESCRIPTION_VIEWED', entityType: 'prescription', entityId: id, requestId: req.id }); res.json({ prescription: result.rows[0] }); } catch (error) { next(error); }
});

export async function orderAccess(id: string, user: AuthUser) { const result = await pool.query('SELECT lo.*, p.user_id AS patient_user_id FROM lab_orders lo JOIN patients p ON p.id = lo.patient_id WHERE lo.id = $1', [id]); const row = result.rows[0]; if (!row) throw notFound(); if (user.role === 'lab_technician' || row.patient_user_id === user.id) return row; if (['doctor', 'nurse'].includes(user.role) && await canManagePatient(user, row.patient_id)) return row; throw notFound(); }
workflowRouter.post('/lab-orders', requireRole('doctor'), validateRequest(labOrderCreateSchema), async (req: AppRequest, res, next) => {
  try { const b = req.body as any; const encounter = await clinicalEncounter(b.encounterId, req.user!); if (encounter.patient_id !== b.patientId || encounter.provider_user_id !== req.user!.id) throw notFound(); const result = await pool.query(`INSERT INTO lab_orders (encounter_id, patient_id, ordered_by, test_name, priority) VALUES ($1,$2,$3,$4,$5) RETURNING *`, [b.encounterId, b.patientId, req.user!.id, b.testName, b.priority]); await recordAudit({ actorUserId: req.user!.id, action: 'LAB_ORDER_CREATED', entityType: 'lab_order', entityId: result.rows[0].id, requestId: req.id }); res.status(201).json({ labOrder: result.rows[0] }); } catch (error) { next(error); }
});
workflowRouter.get('/lab-orders', validateRequest(labOrderListSchema, 'query'), async (req: AppRequest, res, next) => { try { const q = req.query as any; if (!['doctor', 'nurse', 'lab_technician', 'patient'].includes(req.user!.role)) throw notFound(); const values: any[] = []; const clauses: string[] = []; if (req.user!.role === 'patient') { values.push(req.user!.id); clauses.push(`p.user_id = $${values.length}`); } if (q.patientId) { values.push(q.patientId); clauses.push(`lo.patient_id = $${values.length}`); } if (q.status) { values.push(q.status); clauses.push(`lo.status = $${values.length}`); } const page = Number(q.page), size = Number(q.pageSize); values.push(size, (page - 1) * size); const result = await pool.query(`SELECT lo.*, COALESCE(lr.has_final_result, false) AS has_final_result, COALESCE(lr.has_corrected_result, false) AS has_corrected_result FROM lab_orders lo JOIN patients p ON p.id = lo.patient_id LEFT JOIN (SELECT lab_order_id, bool_or(status IN ('final', 'corrected')) AS has_final_result, bool_or(status = 'corrected') AS has_corrected_result FROM lab_results GROUP BY lab_order_id) lr ON lr.lab_order_id = lo.id ${clauses.length ? `WHERE ${clauses.join(' AND ')}` : ''} ORDER BY lo.ordered_at DESC LIMIT $${values.length - 1} OFFSET $${values.length}`, values); res.json({ data: result.rows, pagination: { page, pageSize: size } }); } catch (error) { next(error); } });
workflowRouter.patch('/lab-orders/:id/status', requireRole('doctor', 'lab_technician'), validateRequest(labOrderParamsSchema, 'params'), validateRequest(labStatusSchema), async (req: AppRequest, res, next) => { try { const row = await orderAccess(String(req.params.id), req.user!); const nextStatus = (req.body as any).status; const transitions: Record<string, string[]> = { ordered: ['collected', 'cancelled'], collected: ['in_progress', 'cancelled'], in_progress: ['completed'], completed: [], cancelled: [] }; if (!transitions[row.status]?.includes(nextStatus)) throw conflict(`Cannot transition lab order from ${row.status} to ${nextStatus}`); const result = await pool.query('UPDATE lab_orders SET status = $1 WHERE id = $2 RETURNING *', [nextStatus, row.id]); await recordAudit({ actorUserId: req.user!.id, action: 'LAB_ORDER_STATUS_CHANGED', entityType: 'lab_order', entityId: row.id, requestId: req.id }); res.json({ labOrder: result.rows[0] }); } catch (error) { next(error); } });
workflowRouter.post('/lab-orders/:id/results', requireRole('lab_technician'), validateRequest(labOrderParamsSchema, 'params'), validateRequest(labResultSchema), async (req: AppRequest, res, next) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const access = await orderAccess(String(req.params.id), req.user!);
    const locked = await client.query('SELECT * FROM lab_orders WHERE id = $1 FOR UPDATE', [access.id]);
    const row = locked.rows[0];
    if (!row) throw notFound();
    if (row.status !== 'in_progress' && row.status !== 'completed') throw conflict('Lab order must be in progress before results are entered');
    const b = req.body as any;
    const existing = await client.query("SELECT status FROM lab_results WHERE lab_order_id = $1 AND status IN ('final', 'corrected')", [row.id]);
    if (b.status === 'final' && existing.rowCount) throw conflict('A final or corrected result already exists for this lab order');
    if (b.status === 'corrected' && existing.rows.some((result) => result.status === 'corrected')) throw conflict('A corrected result already exists for this lab order');
    const result = await client.query(`INSERT INTO lab_results (lab_order_id, performed_by, result_value, units, reference_range, status) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`, [row.id, req.user!.id, b.resultValue, b.units ?? null, b.referenceRange ?? null, b.status]);
    await recordAudit({ actorUserId: req.user!.id, action: 'LAB_RESULT_CREATED', entityType: 'lab_result', entityId: result.rows[0].id, requestId: req.id, client });
    await client.query('COMMIT');
    res.status(201).json({ result: result.rows[0] });
  } catch (error) { await client.query('ROLLBACK'); next(error); } finally { client.release(); }
});
workflowRouter.get('/lab-orders/:id/results', validateRequest(labOrderParamsSchema, 'params'), async (req: AppRequest, res, next) => { try { const row = await orderAccess(String(req.params.id), req.user!); const result = await pool.query('SELECT * FROM lab_results WHERE lab_order_id = $1 ORDER BY resulted_at DESC', [row.id]); res.json({ results: result.rows }); } catch (error) { next(error); } });

workflowRouter.post('/waitlist', validateRequest(waitlistCreateSchema), async (req: AppRequest, res, next) => { try { const b = req.body as any; if (!(await canManagePatient(req.user!, b.patientId))) throw notFound(); const result = await pool.query(`INSERT INTO waitlist (patient_id, provider_id, department_id, requested_from, requested_to, notes) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`, [b.patientId, b.providerId ?? null, b.departmentId ?? null, b.requestedFrom, b.requestedTo, b.notes ?? null]); await recordAudit({ actorUserId: req.user!.id, action: 'WAITLIST_ADDED', entityType: 'waitlist', entityId: result.rows[0].id, requestId: req.id }); res.status(201).json({ waitlist: result.rows[0] }); } catch (error) { next(error); } });
workflowRouter.get('/waitlist', validateRequest(waitlistListSchema, 'query'), async (req: AppRequest, res, next) => { try { if (!['admin', 'receptionist', 'doctor', 'nurse'].includes(req.user!.role)) throw notFound(); const q = req.query as any; const values: any[] = []; const clauses: string[] = []; if (q.status) { values.push(q.status); clauses.push(`status = $${values.length}`); } const page = Number(q.page), size = Number(q.pageSize); values.push(size, (page - 1) * size); const result = await pool.query(`SELECT * FROM waitlist ${clauses.length ? `WHERE ${clauses.join(' AND ')}` : ''} ORDER BY created_at LIMIT $${values.length - 1} OFFSET $${values.length}`, values); res.json({ data: result.rows, pagination: { page, pageSize: size } }); } catch (error) { next(error); } });
workflowRouter.patch('/waitlist/:id/cancel', validateRequest(waitlistParamsSchema, 'params'), async (req: AppRequest, res, next) => { try { const id = String(req.params.id); const row = await pool.query('SELECT * FROM waitlist WHERE id = $1', [id]); if (!row.rowCount || !(await canManagePatient(req.user!, row.rows[0].patient_id))) throw notFound(); const result = await pool.query(`UPDATE waitlist SET status = 'cancelled' WHERE id = $1 RETURNING *`, [id]); await recordAudit({ actorUserId: req.user!.id, action: 'WAITLIST_CANCELLED', entityType: 'waitlist', entityId: id, requestId: req.id }); res.json({ waitlist: result.rows[0] }); } catch (error) { next(error); } });
