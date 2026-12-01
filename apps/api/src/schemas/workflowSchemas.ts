import { z } from 'zod';

const uuid = z.string().uuid();
const dateTime = z.string().datetime({ offset: true });

export const appointmentCreateSchema = z.object({
  patientId: uuid,
  providerId: uuid,
  departmentId: uuid,
  startsAt: dateTime,
  endsAt: dateTime,
  reason: z.string().trim().min(2).max(500),
});
export const appointmentListSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  from: dateTime.optional(),
  to: dateTime.optional(),
  providerId: uuid.optional(),
  patientId: uuid.optional(),
  status: z.enum(['scheduled', 'checked_in', 'in_progress', 'completed', 'cancelled', 'no_show']).optional(),
}).refine((value) => !value.from || !value.to || value.from <= value.to, { message: 'from must be before to' });
export const appointmentParamsSchema = z.object({ appointmentId: uuid });
export const statusSchema = z.object({ status: z.enum(['scheduled', 'checked_in', 'in_progress', 'completed', 'cancelled', 'no_show']) });

export const encounterCreateSchema = z.object({ appointmentId: uuid });
export const encounterParamsSchema = z.object({ encounterId: uuid });
export const encounterStatusSchema = z.object({ status: z.enum(['open', 'closed', 'cancelled']) });
export const encounterNotesSchema = z.object({ clinicalSummary: z.string().trim().min(1).max(5000) });

export const prescriptionCreateSchema = z.object({
  encounterId: uuid,
  patientId: uuid,
  medicationName: z.string().trim().min(2).max(200),
  dose: z.string().trim().min(1).max(100),
  route: z.string().trim().min(2).max(80),
  frequency: z.string().trim().min(2).max(120),
  startDate: z.string().date(),
  endDate: z.string().date().optional(),
  instructions: z.string().trim().max(1000).optional(),
}).refine((value) => !value.endDate || value.endDate >= value.startDate, { message: 'endDate must be on or after startDate' });
export const prescriptionListSchema = z.object({ patientId: uuid.optional(), page: z.coerce.number().int().min(1).default(1), pageSize: z.coerce.number().int().min(1).max(100).default(20) });
export const prescriptionParamsSchema = z.object({ id: uuid });

export const labOrderCreateSchema = z.object({ encounterId: uuid, patientId: uuid, testName: z.string().trim().min(2).max(200), priority: z.enum(['routine', 'urgent', 'stat']).default('routine') });
export const labOrderParamsSchema = z.object({ id: uuid });
export const labOrderListSchema = z.object({ patientId: uuid.optional(), status: z.enum(['ordered', 'collected', 'in_progress', 'completed', 'cancelled']).optional(), page: z.coerce.number().int().min(1).default(1), pageSize: z.coerce.number().int().min(1).max(100).default(20) });
export const labStatusSchema = z.object({ status: z.enum(['ordered', 'collected', 'in_progress', 'completed', 'cancelled']) });
export const labResultSchema = z.object({ resultValue: z.string().trim().min(1).max(1000), units: z.string().trim().max(50).optional(), referenceRange: z.string().trim().max(100).optional(), status: z.enum(['preliminary', 'final', 'corrected']).default('final') });

export const waitlistCreateSchema = z.object({ patientId: uuid, providerId: uuid.optional(), departmentId: uuid.optional(), requestedFrom: dateTime, requestedTo: dateTime, notes: z.string().trim().max(500).optional() }).refine((value) => value.providerId || value.departmentId, { message: 'providerId or departmentId is required' }).refine((value) => value.requestedFrom < value.requestedTo, { message: 'requestedFrom must be before requestedTo' });
export const waitlistParamsSchema = z.object({ id: uuid });
export const waitlistListSchema = z.object({ status: z.enum(['waiting', 'offered', 'booked', 'cancelled']).optional(), page: z.coerce.number().int().min(1).default(1), pageSize: z.coerce.number().int().min(1).max(100).default(20) });
