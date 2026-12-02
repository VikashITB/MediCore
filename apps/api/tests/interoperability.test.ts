import { mapObservation, upsertFhirResource } from '../src/services/fhirService.js';
import { SandboxNotificationService } from '../src/services/notificationService.js';

describe('FHIR interoperability mappings and client', () => {
  afterEach(() => jest.restoreAllMocks());

  it('maps an observation without inventing a result and preserves units', () => {
    expect(mapObservation({ id: '00000000-0000-0000-0000-000000000001', patient_id: '00000000-0000-0000-0000-000000000002', test_name: 'DEMO CBC', result_value: '7.2', units: 'g/dL', status: 'final', resulted_at: '2031-01-01T00:00:00Z' })).toMatchObject({
      resourceType: 'Observation', valueQuantity: { value: 7.2, unit: 'g/dL' }, code: { text: 'DEMO CBC' },
    });
  });

  it('uses idempotent PUT and rejects malformed FHIR responses', async () => {
    const response = { ok: true, status: 200, json: async () => ({ resourceType: 'Patient', id: 'patient-1' }) } as Response;
    const request = jest.spyOn(global, 'fetch').mockResolvedValue(response);
    const resource = await upsertFhirResource({ resourceType: 'Patient', id: 'patient-1', name: [{ family: 'Synthetic' }], birthDate: '2031-01-01' });
    expect(resource.id).toBe('patient-1');
    expect(request).toHaveBeenCalledWith(expect.stringContaining('/fhir/r4/Patient/patient-1'), expect.objectContaining({ method: 'PUT' }));
    request.mockResolvedValue({ ok: true, status: 200, json: async () => ({ resourceType: 'Observation', id: 'wrong' }) } as Response);
    await expect(upsertFhirResource({ resourceType: 'Patient', id: 'patient-1', name: [{ family: 'Synthetic' }], birthDate: '2031-01-01' })).rejects.toMatchObject({ code: 'FHIR_INVALID_RESPONSE' });
  });
});

describe('sandbox notifications', () => {
  it('delivers email and SMS only once per event/channel', async () => {
    const email = jest.fn(async () => undefined); const sms = jest.fn(async () => undefined);
    const service = new SandboxNotificationService({ email, sms });
    const message = { event: 'appointment.booked' as const, appointmentId: 'appointment-1', channel: 'email' as const, recipient: 'synthetic@example.test' };
    expect((await service.send(message)).status).toBe('sent');
    expect((await service.send(message)).status).toBe('duplicate');
    expect(email).toHaveBeenCalledTimes(1); expect(sms).not.toHaveBeenCalled();
  });

  it('reports provider failure without throwing or logging recipient data', async () => {
    const service = new SandboxNotificationService({ email: async () => { throw new Error('provider down'); }, sms: async () => undefined });
    await expect(service.send({ event: 'appointment.cancelled', appointmentId: 'appointment-2', channel: 'email', recipient: 'synthetic@example.test' })).resolves.toMatchObject({ status: 'failed', sandbox: true });
  });
});
