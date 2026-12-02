import { z } from 'zod';

const uuid = z.string().uuid();
export const patientSyncParamsSchema = z.object({ patientId: uuid });
export const appointmentSyncParamsSchema = z.object({ appointmentId: uuid });
export const encounterSyncParamsSchema = z.object({ encounterId: uuid });
export const observationSyncParamsSchema = z.object({ observationId: uuid });
export const fhirResourceParamsSchema = z.object({ resourceType: z.enum(['Patient', 'Appointment', 'Encounter', 'Observation']), id: uuid });
