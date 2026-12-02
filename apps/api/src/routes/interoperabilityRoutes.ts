import { Router } from 'express';
import { pool } from '../db.js';
import { authenticate } from '../middleware/authenticate.js';
import { requireRole } from '../middleware/requireRole.js';
import { validateRequest } from '../middleware/validateRequest.js';
import { recordAudit } from '../services/auditService.js';
import { appointmentFor, canManagePatient, encounterAccess, orderAccess } from './workflowRoutes.js';
import { checkFhirHealth, getFhirResource, mapAppointment, mapEncounter, mapObservation, mapPatient, upsertFhirResource } from '../services/fhirService.js';
import type { FhirResourceType } from '../services/fhirTypes.js';
import type { AppRequest, AuthUser } from '../types.js';
import { HttpError } from '../utils/errors.js';
import { appointmentSyncParamsSchema, encounterSyncParamsSchema, fhirResourceParamsSchema, observationSyncParamsSchema, patientSyncParamsSchema } from '../schemas/interoperabilitySchemas.js';

export const interoperabilityRouter = Router();
interoperabilityRouter.use(authenticate);

const notFound = () => new HttpError(404, 'NOT_FOUND', 'Requested record was not found');

async function patientRow(id: string, user: AuthUser, clinical: boolean) {
  const result = await pool.query('SELECT p.*, u.email AS user_email FROM patients p LEFT JOIN users u ON u.id = p.user_id WHERE p.id = $1', [id]);
  const row = result.rows[0];
  if (!row) throw notFound();
  const allowed = clinical ? await canManagePatient(user, id) : ['admin', 'receptionist'].includes(user.role) || await canManagePatient(user, id);
  if (!allowed) throw notFound();
  return row;
}

async function sync(resource: any, req: AppRequest) {
  const result = await upsertFhirResource(resource);
  await recordAudit({ actorUserId: req.user!.id, action: 'FHIR_RESOURCE_SYNCED', entityType: resource.resourceType.toLowerCase(), entityId: resource.id, requestId: req.id, metadata: { resourceType: resource.resourceType } });
  return result;
}

interoperabilityRouter.get('/fhir/health', requireRole('admin', 'doctor', 'nurse', 'receptionist', 'lab_technician'), async (_req, res, next) => {
  try { res.json({ fhir: await checkFhirHealth() }); } catch (error) { next(error); }
});

interoperabilityRouter.post('/fhir/patients/:patientId/sync', requireRole('admin', 'doctor', 'nurse', 'receptionist', 'patient'), validateRequest(patientSyncParamsSchema, 'params'), async (req: AppRequest, res, next) => {
  try { const row = await patientRow(String(req.params.patientId), req.user!, false); res.status(200).json({ resource: await sync(mapPatient(row), req), synchronization: { status: 'synced', idempotent: true } }); } catch (error) { next(error); }
});

interoperabilityRouter.post('/fhir/appointments/:appointmentId/sync', requireRole('admin', 'doctor', 'nurse', 'receptionist', 'patient'), validateRequest(appointmentSyncParamsSchema, 'params'), async (req: AppRequest, res, next) => {
  try { const row = await appointmentFor(String(req.params.appointmentId), req.user!); res.status(200).json({ resource: await sync(mapAppointment(row), req), synchronization: { status: 'synced', idempotent: true } }); } catch (error) { next(error); }
});

interoperabilityRouter.post('/fhir/encounters/:encounterId/sync', requireRole('doctor', 'nurse', 'patient'), validateRequest(encounterSyncParamsSchema, 'params'), async (req: AppRequest, res, next) => {
  try { const row = await encounterAccess(String(req.params.encounterId), req.user!); res.status(200).json({ resource: await sync(mapEncounter(row), req), synchronization: { status: 'synced', idempotent: true } }); } catch (error) { next(error); }
});

async function observationRow(id: string, user: AuthUser) {
  const result = await pool.query(`SELECT lr.*, lo.test_name, lo.patient_id FROM lab_results lr JOIN lab_orders lo ON lo.id = lr.lab_order_id WHERE lr.id = $1`, [id]);
  const row = result.rows[0];
  if (!row) throw notFound();
  await orderAccess(row.lab_order_id, user);
  return row;
}

interoperabilityRouter.post('/fhir/observations/:observationId/sync', requireRole('lab_technician', 'doctor', 'nurse', 'patient'), validateRequest(observationSyncParamsSchema, 'params'), async (req: AppRequest, res, next) => {
  try { const row = await observationRow(String(req.params.observationId), req.user!); res.status(200).json({ resource: await sync(mapObservation(row), req), synchronization: { status: 'synced', idempotent: true } }); } catch (error) { next(error); }
});

interoperabilityRouter.get('/fhir/:resourceType/:id', validateRequest(fhirResourceParamsSchema, 'params'), async (req: AppRequest, res, next) => {
  try {
    const type = req.params.resourceType as FhirResourceType;
    if (type === 'Patient') await patientRow(String(req.params.id), req.user!, false);
    if (type === 'Appointment') await appointmentFor(String(req.params.id), req.user!);
    if (type === 'Encounter') await encounterAccess(String(req.params.id), req.user!);
    if (type === 'Observation') await observationRow(String(req.params.id), req.user!);
    res.json({ resource: await getFhirResource(type, String(req.params.id)) });
  } catch (error) { next(error); }
});
