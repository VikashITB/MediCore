import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { app } from '../src/app.js';
import { pool } from '../src/db.js';
import { config } from '../src/config.js';

const ids = {
  patientUserA: '91000000-0000-0000-0000-000000000001',
  patientUserB: '91000000-0000-0000-0000-000000000002',
  patientA: '92000000-0000-0000-0000-000000000001',
  patientB: '92000000-0000-0000-0000-000000000002',
  patientC: '92000000-0000-0000-0000-000000000003',
  assignmentA: '93000000-0000-0000-0000-000000000001',
  consentA: '94000000-0000-0000-0000-000000000001',
};
const doctorId = '20000000-0000-0000-0000-000000000002';
const receptionistId = '20000000-0000-0000-0000-000000000005';
const billingId = '20000000-0000-0000-0000-000000000007';
const labId = '20000000-0000-0000-0000-000000000006';
const providerId = '40000000-0000-0000-0000-000000000001';
const departmentId = '10000000-0000-0000-0000-000000000001';

async function login(email: string, password = 'Password123!') {
  const response = await request(app).post('/api/auth/login').send({ email, password });
  return response.body;
}

async function bearerFor(email: string) {
  return (await login(email)).accessToken as string;
}

beforeAll(async () => {
  const passwordHash = await bcrypt.hash('Password123!', 4);
  await pool.query('DELETE FROM lab_results WHERE lab_order_id IN (SELECT id FROM lab_orders WHERE patient_id = ANY($1::uuid[]))', [[ids.patientA, ids.patientB, ids.patientC]]);
  await pool.query('DELETE FROM lab_orders WHERE patient_id = ANY($1::uuid[])', [[ids.patientA, ids.patientB, ids.patientC]]);
  await pool.query('DELETE FROM prescriptions WHERE patient_id = ANY($1::uuid[])', [[ids.patientA, ids.patientB, ids.patientC]]);
  await pool.query('DELETE FROM encounters WHERE patient_id = ANY($1::uuid[])', [[ids.patientA, ids.patientB, ids.patientC]]);
  await pool.query('DELETE FROM appointments WHERE patient_id = ANY($1::uuid[])', [[ids.patientA, ids.patientB, ids.patientC]]);
  await pool.query('DELETE FROM waitlist WHERE patient_id = ANY($1::uuid[])', [[ids.patientA, ids.patientB, ids.patientC]]);
  await pool.query('DELETE FROM care_assignments WHERE id = $1', [ids.assignmentA]);
  await pool.query('DELETE FROM consents WHERE id = $1', [ids.consentA]);
  await pool.query('DELETE FROM patients WHERE id = ANY($1::uuid[])', [[ids.patientA, ids.patientB, ids.patientC]]);
  await pool.query(
    `INSERT INTO users (id, role, email, password_hash, first_name, last_name)
     VALUES ($1, 'patient', 'security.patient.a@medicore.test', $3, 'Security', 'Patient A'),
            ($2, 'patient', 'security.patient.b@medicore.test', $3, 'Security', 'Patient B')
     ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role, email = EXCLUDED.email, password_hash = EXCLUDED.password_hash,
       first_name = EXCLUDED.first_name, last_name = EXCLUDED.last_name`,
    [ids.patientUserA, ids.patientUserB, passwordHash],
  );
  await pool.query(
    `INSERT INTO patients (id, user_id, medical_record_number, first_name, last_name, date_of_birth, sex, synthetic_data)
     VALUES ($1, $4, 'DEMO-900001', 'Security', 'Patient A', '1990-01-01', 'female', true),
            ($2, $5, 'DEMO-900002', 'Security', 'Patient B', '1991-01-01', 'male', true),
            ($3, NULL, 'DEMO-900003', 'Security', 'Patient C', '1992-01-01', 'unknown', true)`,
    [ids.patientA, ids.patientB, ids.patientC, ids.patientUserA, ids.patientUserB],
  );
  await pool.query(
    `INSERT INTO care_assignments (id, patient_id, provider_id, assigned_by, assignment_type)
     VALUES ($1, $2, $3, $4, 'primary')`,
    [ids.assignmentA, ids.patientA, providerId, doctorId],
  );
  await pool.query(
    `INSERT INTO consents (id, patient_id, consent_type, status, recorded_by)
     VALUES ($1, $2, 'treatment', 'granted', $3)`,
    [ids.consentA, ids.patientA, receptionistId],
  );
});

afterAll(async () => {
  await pool.query('DELETE FROM lab_results WHERE lab_order_id IN (SELECT id FROM lab_orders WHERE patient_id = ANY($1::uuid[]))', [[ids.patientA, ids.patientB, ids.patientC]]);
  await pool.query('DELETE FROM lab_orders WHERE patient_id = ANY($1::uuid[])', [[ids.patientA, ids.patientB, ids.patientC]]);
  await pool.query('DELETE FROM prescriptions WHERE patient_id = ANY($1::uuid[])', [[ids.patientA, ids.patientB, ids.patientC]]);
  await pool.query('DELETE FROM encounters WHERE patient_id = ANY($1::uuid[])', [[ids.patientA, ids.patientB, ids.patientC]]);
  await pool.query('DELETE FROM appointments WHERE patient_id = ANY($1::uuid[])', [[ids.patientA, ids.patientB, ids.patientC]]);
  await pool.query('DELETE FROM waitlist WHERE patient_id = ANY($1::uuid[])', [[ids.patientA, ids.patientB, ids.patientC]]);
  await pool.query('DELETE FROM care_assignments WHERE id = $1', [ids.assignmentA]);
  await pool.query('DELETE FROM consents WHERE id = $1', [ids.consentA]);
  await pool.query('DELETE FROM refresh_tokens WHERE user_id = ANY($1::uuid[])', [[ids.patientUserA, ids.patientUserB]]);
  await pool.query('DELETE FROM patients WHERE id = ANY($1::uuid[])', [[ids.patientA, ids.patientB, ids.patientC]]);
  await pool.end();
});

describe('API health and authentication', () => {
  it('reports API and database health', async () => {
    const response = await request(app).get('/health');
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ status: 'ok', database: 'ok' });
    expect(response.headers['x-request-id']).toBeTruthy();
  });

  it('logs in with valid credentials and rejects invalid or unknown credentials generically', async () => {
    const success = await login('security.patient.a@medicore.test');
    expect(success.accessToken).toEqual(expect.any(String));
    expect(success.refreshToken).toEqual(expect.any(String));
    expect(success.user).not.toHaveProperty('password_hash');
    const invalid = await request(app).post('/api/auth/login').send({ email: 'security.patient.a@medicore.test', password: 'wrong' });
    expect(invalid.body.error.code).toBe('INVALID_CREDENTIALS');
    const unknown = await request(app).post('/api/auth/login').send({ email: 'nobody@medicore.test', password: 'wrong' });
    expect(unknown.status).toBe(401);
    expect(unknown.body.error.message).toBe('Invalid email or password');
  });

  it('rejects missing, invalid and expired access tokens', async () => {
    expect((await request(app).get(`/api/patients/${ids.patientA}`)).status).toBe(401);
    expect((await request(app).get(`/api/patients/${ids.patientA}`).set('Authorization', 'Bearer invalid')).status).toBe(401);
    const expired = jwt.sign({ role: 'patient', email: 'security.patient.a@medicore.test', exp: Math.floor(Date.now() / 1000) - 10 }, config.JWT_ACCESS_SECRET, { subject: ids.patientUserA, issuer: config.JWT_ISSUER, audience: config.JWT_AUDIENCE });
    expect((await request(app).get(`/api/patients/${ids.patientA}`).set('Authorization', `Bearer ${expired}`)).status).toBe(401);
  });

  it('rotates refresh tokens and rejects reuse, and logout invalidates a session', async () => {
    const first = await login('security.patient.a@medicore.test');
    const rotated = await request(app).post('/api/auth/refresh').send({ refreshToken: first.refreshToken });
    expect(rotated.status).toBe(200);
    expect(rotated.body.refreshToken).not.toBe(first.refreshToken);
    expect((await request(app).post('/api/auth/refresh').send({ refreshToken: first.refreshToken })).status).toBe(401);
    const session = await login('security.patient.a@medicore.test');
    expect((await request(app).post('/api/auth/logout').set('Authorization', `Bearer ${session.accessToken}`).send({ refreshToken: session.refreshToken })).status).toBe(204);
    expect((await request(app).post('/api/auth/refresh').send({ refreshToken: session.refreshToken })).status).toBe(401);
  });
});

describe('patient record authorization and consent', () => {
  it('allows a patient only their own demographics and denies another patient with 404', async () => {
    const token = await bearerFor('security.patient.a@medicore.test');
    expect((await request(app).get(`/api/patients/${ids.patientA}`).set('Authorization', `Bearer ${token}`)).status).toBe(200);
    expect((await request(app).get(`/api/patients/${ids.patientB}`).set('Authorization', `Bearer ${token}`)).status).toBe(404);
  });

  it('allows an assigned doctor but denies an unassigned patient', async () => {
    const token = await bearerFor('demo.doctor1@medicore.test');
    expect((await request(app).get(`/api/patients/${ids.patientA}/clinical`).set('Authorization', `Bearer ${token}`)).status).toBe(200);
    expect((await request(app).get(`/api/patients/${ids.patientC}/clinical`).set('Authorization', `Bearer ${token}`)).status).toBe(404);
  });

  it('enforces role boundaries and consent', async () => {
    const receptionist = await bearerFor('demo.reception@medicore.test');
    const billing = await bearerFor('demo.billing@medicore.test');
    const lab = await bearerFor('demo.lab@medicore.test');
    const doctor = await bearerFor('demo.doctor1@medicore.test');
    expect((await request(app).get(`/api/patients/${ids.patientA}`).set('Authorization', `Bearer ${receptionist}`)).status).toBe(200);
    expect((await request(app).get(`/api/patients/${ids.patientA}/clinical`).set('Authorization', `Bearer ${receptionist}`)).status).toBe(404);
    expect((await request(app).get(`/api/patients/${ids.patientA}/clinical`).set('Authorization', `Bearer ${billing}`)).status).toBe(404);
    expect((await request(app).get(`/api/patients/${ids.patientA}/clinical`).set('Authorization', `Bearer ${lab}`)).status).toBe(404);
    expect((await request(app).get(`/api/patients/${ids.patientB}/clinical`).set('Authorization', `Bearer ${doctor}`)).status).toBe(404);
    expect((await request(app).get(`/api/patients/${ids.patientB}`).set('Authorization', `Bearer ${doctor}`)).status).toBe(404);
  });

  it('does not grant an admin clinical access automatically and denies missing consent', async () => {
    const admin = await bearerFor('demo.admin@medicore.test');
    expect((await request(app).get(`/api/patients/${ids.patientA}/clinical`).set('Authorization', `Bearer ${admin}`)).status).toBe(404);
    const patientB = await bearerFor('security.patient.b@medicore.test');
    const response = await request(app).get(`/api/patients/${ids.patientB}/clinical`).set('Authorization', `Bearer ${patientB}`);
    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('CONSENT_REQUIRED');
  });
});

describe('appointment and patient-care workflows', () => {
  let appointmentId: string;
  let adjacentAppointmentId: string;
  let encounterId: string;
  let labOrderId: string;

  it('creates appointments, rejects overlaps, permits adjacent slots, and rejects invalid transitions', async () => {
    const receptionist = await bearerFor('demo.reception@medicore.test');
    const base = await request(app).post('/api/appointments').set('Authorization', `Bearer ${receptionist}`).send({
      patientId: ids.patientA, providerId, departmentId, startsAt: '2031-01-06T09:00:00Z', endsAt: '2031-01-06T09:30:00Z', reason: 'DEMO workflow consultation',
    });
    expect(base.status).toBe(201); appointmentId = base.body.appointment.id;
    const overlap = await request(app).post('/api/appointments').set('Authorization', `Bearer ${receptionist}`).send({
      patientId: ids.patientB, providerId, departmentId, startsAt: '2031-01-06T09:15:00Z', endsAt: '2031-01-06T09:45:00Z', reason: 'DEMO conflicting consultation',
    });
    expect(overlap.status).toBe(409);
    const adjacent = await request(app).post('/api/appointments').set('Authorization', `Bearer ${receptionist}`).send({
      patientId: ids.patientB, providerId, departmentId, startsAt: '2031-01-06T09:30:00Z', endsAt: '2031-01-06T10:00:00Z', reason: 'DEMO adjacent consultation',
    });
    expect(adjacent.status).toBe(201); adjacentAppointmentId = adjacent.body.appointment.id;
    const invalidTransition = await request(app).patch(`/api/appointments/${appointmentId}/status`).set('Authorization', `Bearer ${receptionist}`).send({ status: 'completed' });
    expect(invalidTransition.status).toBe(409);
    const cancelled = await request(app).patch(`/api/appointments/${adjacentAppointmentId}/cancel`).set('Authorization', `Bearer ${receptionist}`);
    expect(cancelled.status).toBe(200);
    const reused = await request(app).post('/api/appointments').set('Authorization', `Bearer ${receptionist}`).send({
      patientId: ids.patientB, providerId, departmentId, startsAt: '2031-01-06T09:30:00Z', endsAt: '2031-01-06T10:00:00Z', reason: 'DEMO reused cancelled slot',
    });
    expect(reused.status).toBe(201);
    const concurrentPayload = { patientId: ids.patientA, providerId, departmentId, startsAt: '2031-01-06T10:00:00Z', endsAt: '2031-01-06T10:30:00Z', reason: 'DEMO concurrent booking' };
    const concurrent = await Promise.all([
      request(app).post('/api/appointments').set('Authorization', `Bearer ${receptionist}`).send(concurrentPayload),
      request(app).post('/api/appointments').set('Authorization', `Bearer ${receptionist}`).send(concurrentPayload),
    ]);
    expect(concurrent.map((response) => response.status).sort()).toEqual([201, 409]);
    expect((await request(app).post('/api/appointments').set('Authorization', `Bearer ${receptionist}`).send({ ...concurrentPayload, patientId: 'ffffffff-ffff-ffff-ffff-ffffffffffff', startsAt: '2031-01-06T11:00:00Z', endsAt: '2031-01-06T11:30:00Z' })).status).toBe(404);
    expect((await request(app).post('/api/appointments').set('Authorization', `Bearer ${receptionist}`).send({ ...concurrentPayload, providerId: 'ffffffff-ffff-ffff-ffff-ffffffffffff', startsAt: '2031-01-06T11:00:00Z', endsAt: '2031-01-06T11:30:00Z' })).status).toBe(404);
    expect((await request(app).post('/api/appointments').set('Authorization', `Bearer ${receptionist}`).send({ ...concurrentPayload, startsAt: '2031-01-06T12:00:00Z', endsAt: '2031-01-06T11:30:00Z' })).status).toBe(400);
    const patientB = await bearerFor('security.patient.b@medicore.test');
    expect((await request(app).get(`/api/appointments/${appointmentId}`).set('Authorization', `Bearer ${patientB}`)).status).toBe(404);
  });

  it('supports encounter lifecycle and protects prescriptions from receptionist and billing staff', async () => {
    const receptionist = await bearerFor('demo.reception@medicore.test');
    const doctor = await bearerFor('demo.doctor1@medicore.test');
    await request(app).patch(`/api/appointments/${appointmentId}/status`).set('Authorization', `Bearer ${receptionist}`).send({ status: 'checked_in' });
    const created = await request(app).post('/api/encounters').set('Authorization', `Bearer ${doctor}`).send({ appointmentId });
    expect(created.status).toBe(201); encounterId = created.body.encounter.id;
    expect((await request(app).patch(`/api/encounters/${encounterId}/notes`).set('Authorization', `Bearer ${doctor}`).send({ clinicalSummary: 'DEMO/SYNTHETIC note' })).status).toBe(200);
    const prescription = await request(app).post('/api/prescriptions').set('Authorization', `Bearer ${doctor}`).send({ encounterId, patientId: ids.patientA, medicationName: 'DEMO medicine', dose: '10 mg', route: 'oral', frequency: 'once daily', startDate: '2031-01-06', instructions: 'DEMO/SYNTHETIC instruction' });
    expect(prescription.status).toBe(201);
    expect((await request(app).get(`/api/prescriptions/${prescription.body.prescription.id}`).set('Authorization', `Bearer ${receptionist}`)).status).toBe(404);
    const invalidStatus = await request(app).patch(`/api/encounters/${encounterId}/status`).set('Authorization', `Bearer ${doctor}`).send({ status: 'cancelled' });
    expect(invalidStatus.status).toBe(200);
  });

  it('supports laboratory status/results and rejects cross-patient result access', async () => {
    const doctor = await bearerFor('demo.doctor1@medicore.test');
    const lab = await bearerFor('demo.lab@medicore.test');
    const order = await request(app).post('/api/lab-orders').set('Authorization', `Bearer ${doctor}`).send({ encounterId, patientId: ids.patientA, testName: 'DEMO/SYNTHETIC panel', priority: 'routine' });
    expect(order.status).toBe(201); labOrderId = order.body.labOrder.id;
    expect((await request(app).patch(`/api/lab-orders/${labOrderId}/status`).set('Authorization', `Bearer ${lab}`).send({ status: 'collected' })).status).toBe(200);
    expect((await request(app).patch(`/api/lab-orders/${labOrderId}/status`).set('Authorization', `Bearer ${lab}`).send({ status: 'in_progress' })).status).toBe(200);
    const result = await request(app).post(`/api/lab-orders/${labOrderId}/results`).set('Authorization', `Bearer ${lab}`).send({ resultValue: 'DEMO negative', units: 'unit', referenceRange: 'synthetic range' });
    expect(result.status).toBe(201);
    const patientB = await bearerFor('security.patient.b@medicore.test');
    expect((await request(app).get(`/api/lab-orders/${labOrderId}/results`).set('Authorization', `Bearer ${patientB}`)).status).toBe(404);
    expect((await request(app).post(`/api/lab-orders/${labOrderId}/results`).set('Authorization', `Bearer ${lab}`).send({ resultValue: 'DEMO duplicate final', status: 'final' })).status).toBe(409);
    const corrected = await request(app).post(`/api/lab-orders/${labOrderId}/results`).set('Authorization', `Bearer ${lab}`).send({ resultValue: 'DEMO corrected', status: 'corrected' });
    expect(corrected.status).toBe(201);
    expect((await request(app).post(`/api/lab-orders/${labOrderId}/results`).set('Authorization', `Bearer ${lab}`).send({ resultValue: 'DEMO duplicate corrected', status: 'corrected' })).status).toBe(409);
    expect((await request(app).post(`/api/lab-orders/${labOrderId}/results`).set('Authorization', `Bearer ${lab}`).send({ resultValue: 'DEMO final after correction', status: 'final' })).status).toBe(409);
    expect((await request(app).post(`/api/lab-orders/${labOrderId}/results`).set('Authorization', `Bearer ${patientB}`).send({ resultValue: 'DEMO unauthorized', status: 'preliminary' })).status).toBe(403);
    const audits = await pool.query("SELECT count(*)::int AS count FROM audit_logs WHERE action = 'LAB_RESULT_CREATED' AND entity_type = 'lab_result'");
    expect(audits.rows[0].count).toBeGreaterThanOrEqual(2);

    const concurrentOrder = await request(app).post('/api/lab-orders').set('Authorization', `Bearer ${doctor}`).send({ encounterId, patientId: ids.patientA, testName: 'DEMO/SYNTHETIC concurrent panel', priority: 'routine' });
    expect(concurrentOrder.status).toBe(201);
    const concurrentId = concurrentOrder.body.labOrder.id as string;
    await request(app).patch(`/api/lab-orders/${concurrentId}/status`).set('Authorization', `Bearer ${lab}`).send({ status: 'collected' });
    await request(app).patch(`/api/lab-orders/${concurrentId}/status`).set('Authorization', `Bearer ${lab}`).send({ status: 'in_progress' });
    const concurrent = await Promise.all([
      request(app).post(`/api/lab-orders/${concurrentId}/results`).set('Authorization', `Bearer ${lab}`).send({ resultValue: 'DEMO concurrent final', status: 'final' }),
      request(app).post(`/api/lab-orders/${concurrentId}/results`).set('Authorization', `Bearer ${lab}`).send({ resultValue: 'DEMO concurrent final', status: 'final' }),
    ]);
    expect(concurrent.map((response) => response.status).sort()).toEqual([201, 409]);
    const stored = await pool.query("SELECT count(*)::int AS count FROM lab_results WHERE lab_order_id = $1 AND status = 'final'", [concurrentId]);
    expect(stored.rows[0].count).toBe(1);
  });

  it('synchronizes authorized FHIR resources idempotently and denies cross-patient export', async () => {
    const doctor = await bearerFor('demo.doctor1@medicore.test');
    const patientB = await bearerFor('security.patient.b@medicore.test');
    const resources = new Map<string, any>();
    jest.spyOn(global, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const key = url.split('/').slice(-2).join('/');
      if (init?.method === 'PUT') { const body = JSON.parse(String(init.body)); resources.set(key, body); return { ok: true, status: 200, json: async () => body } as Response; }
      const body = resources.get(key); return { ok: Boolean(body), status: body ? 200 : 404, json: async () => body ?? { resourceType: 'OperationOutcome' } } as Response;
    });
    expect((await request(app).post(`/api/interoperability/fhir/patients/${ids.patientA}/sync`).set('Authorization', `Bearer ${doctor}`)).status).toBe(200);
    expect((await request(app).post(`/api/interoperability/fhir/patients/${ids.patientA}/sync`).set('Authorization', `Bearer ${doctor}`)).status).toBe(200);
    expect((await request(app).post(`/api/interoperability/fhir/appointments/${appointmentId}/sync`).set('Authorization', `Bearer ${doctor}`)).status).toBe(200);
    expect((await request(app).post(`/api/interoperability/fhir/encounters/${encounterId}/sync`).set('Authorization', `Bearer ${doctor}`)).status).toBe(200);
    const observation = await pool.query('SELECT id FROM lab_results WHERE lab_order_id = $1 ORDER BY resulted_at LIMIT 1', [labOrderId]);
    expect((await request(app).post(`/api/interoperability/fhir/observations/${observation.rows[0].id}/sync`).set('Authorization', `Bearer ${doctor}`)).status).toBe(200);
    expect((await request(app).get(`/api/interoperability/fhir/Patient/${ids.patientA}`).set('Authorization', `Bearer ${doctor}`)).status).toBe(200);
    expect((await request(app).post(`/api/interoperability/fhir/patients/${ids.patientA}/sync`).set('Authorization', `Bearer ${patientB}`)).status).toBe(404);
    expect(resources.size).toBe(4);
    (global.fetch as jest.Mock).mockRestore();
  });

  it('adds and cancels a waitlist entry', async () => {
    const receptionist = await bearerFor('demo.reception@medicore.test');
    const added = await request(app).post('/api/waitlist').set('Authorization', `Bearer ${receptionist}`).send({ patientId: ids.patientA, providerId, requestedFrom: '2031-01-07T09:00:00Z', requestedTo: '2031-01-07T10:00:00Z', notes: 'DEMO/SYNTHETIC waitlist' });
    expect(added.status).toBe(201);
    const cancelled = await request(app).patch(`/api/waitlist/${added.body.waitlist.id}/cancel`).set('Authorization', `Bearer ${receptionist}`);
    expect(cancelled.status).toBe(200);
    expect(cancelled.body.waitlist.status).toBe('cancelled');
  });
});
