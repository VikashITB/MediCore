import { config } from '../config.js';
import { HttpError } from '../utils/errors.js';
import type { FhirResource, FhirResourceType } from './fhirTypes.js';
import { fhirReference } from './fhirTypes.js';

function safeDate(value: unknown): string | undefined {
  if (!value) return undefined;
  const date = new Date(String(value));
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

function requiredResource(resource: FhirResource): FhirResource {
  if (!resource || !resource.resourceType || !resource.id) throw new HttpError(502, 'FHIR_INVALID_RESOURCE', 'FHIR resource validation failed');
  const valid = resource.resourceType === 'Patient' ? Boolean(resource.name && resource.birthDate)
    : resource.resourceType === 'Appointment' ? Boolean(resource.status && resource.participant)
      : resource.resourceType === 'Encounter' ? Boolean(resource.status && resource.subject)
        : Boolean(resource.status && resource.code && resource.subject && (resource.valueString || resource.valueQuantity));
  if (!valid) throw new HttpError(400, 'FHIR_INVALID_RESOURCE', 'FHIR resource validation failed');
  return resource;
}

export function mapPatient(row: any): FhirResource {
  const resource: FhirResource = {
    resourceType: 'Patient', id: String(row.id),
    identifier: [{ system: 'https://medicore.test/mrn', value: row.medical_record_number }],
    name: [{ family: row.last_name, given: [row.first_name] }],
    gender: row.sex && ['female', 'male', 'other', 'unknown'].includes(row.sex) ? row.sex : 'unknown',
    birthDate: String(row.date_of_birth).slice(0, 10),
  };
  const telecom = [{ system: 'phone', value: row.phone }, { system: 'email', value: row.email }].filter((item) => item.value);
  if (telecom.length) resource.telecom = telecom;
  return requiredResource(resource);
}

export function mapAppointment(row: any): FhirResource {
  const status = ({ scheduled: 'booked', confirmed: 'booked', checked_in: 'arrived', completed: 'fulfilled', cancelled: 'cancelled', no_show: 'noshow' } as Record<string, string>)[row.status] ?? 'proposed';
  return requiredResource({
    resourceType: 'Appointment', id: String(row.id), status,
    description: row.reason,
    start: safeDate(row.starts_at), end: safeDate(row.ends_at),
    participant: [fhirReference('Patient', String(row.patient_id)), fhirReference('Practitioner', String(row.provider_id))],
  });
}

export function mapEncounter(row: any): FhirResource {
  const status = ({ open: 'in-progress', closed: 'finished', cancelled: 'cancelled' } as Record<string, string>)[row.status] ?? 'unknown';
  const resource: FhirResource = {
    resourceType: 'Encounter', id: String(row.id), status,
    subject: fhirReference('Patient', String(row.patient_id)),
    participant: [{ individual: fhirReference('Practitioner', String(row.provider_id)) }],
    period: { start: safeDate(row.started_at), end: safeDate(row.ended_at) },
  };
  if (row.clinical_summary) resource.text = { status: 'generated', div: String(row.clinical_summary) };
  return requiredResource(resource);
}

function numericValue(value: string): number | undefined {
  const trimmed = value.trim();
  if (!/^-?(?:\d+\.?\d*|\.\d+)$/.test(trimmed)) return undefined;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : undefined;
}

export function mapObservation(row: any): FhirResource {
  const status = ({ preliminary: 'preliminary', final: 'final', corrected: 'amended' } as Record<string, string>)[row.status] ?? 'unknown';
  const value = String(row.result_value);
  const number = numericValue(value);
  const resource: FhirResource = {
    resourceType: 'Observation', id: String(row.id), status,
    code: { text: row.test_name },
    subject: fhirReference('Patient', String(row.patient_id)),
    effectiveDateTime: safeDate(row.resulted_at),
  };
  if (number !== undefined && row.units) resource.valueQuantity = { value: number, unit: row.units };
  else {
    resource.valueString = value;
    if (row.units) resource.extension = [{ url: 'https://medicore.test/fhir/StructureDefinition/result-units', valueString: row.units }];
  }
  return requiredResource(resource);
}

function fhirError(status: number, message: string): HttpError {
  return new HttpError(status, status === 504 ? 'FHIR_TIMEOUT' : 'FHIR_UNAVAILABLE', message);
}

async function requestJson(path: string, init: RequestInit = {}, retryable = false): Promise<any> {
  const attempts = retryable ? config.FHIR_MAX_RETRIES + 1 : 1;
  let lastError: unknown;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), config.FHIR_TIMEOUT_MS);
    try {
      const response = await fetch(`${config.FHIR_BASE_URL.replace(/\/$/, '')}${path}`, { ...init, signal: controller.signal, headers: { 'Content-Type': 'application/fhir+json', ...(init.headers ?? {}) } });
      const body = await response.json().catch(() => null);
      if (!response.ok) {
        if (retryable && (response.status === 408 || response.status === 429 || response.status >= 500) && attempt + 1 < attempts) continue;
        throw fhirError(response.status >= 500 ? 502 : response.status, 'FHIR service rejected the request');
      }
      if (body && body.resourceType === 'OperationOutcome') throw fhirError(502, 'FHIR service returned an error resource');
      return body;
    } catch (error) {
      lastError = error;
      if (error instanceof HttpError) throw error;
      if (attempt + 1 < attempts) continue;
      throw fhirError(error instanceof Error && error.name === 'AbortError' ? 504 : 502, error instanceof Error && error.name === 'AbortError' ? 'FHIR service timed out' : 'FHIR service is unavailable');
    } finally { clearTimeout(timeout); }
  }
  throw lastError instanceof HttpError ? lastError : fhirError(502, 'FHIR service is unavailable');
}

export async function checkFhirHealth(): Promise<{ status: string; baseUrl: string }> {
  await requestJson('/health');
  return { status: 'ok', baseUrl: config.FHIR_BASE_URL };
}

export async function upsertFhirResource(resource: FhirResource): Promise<FhirResource> {
  const body = requiredResource(resource);
  const result = await requestJson(`/fhir/r4/${body.resourceType}/${encodeURIComponent(body.id)}`, { method: 'PUT', body: JSON.stringify(body) }, true);
  if (!result || result.resourceType !== body.resourceType || String(result.id) !== body.id) throw new HttpError(502, 'FHIR_INVALID_RESPONSE', 'FHIR service returned an invalid resource');
  return result as FhirResource;
}

export async function getFhirResource(type: FhirResourceType, id: string): Promise<FhirResource> {
  const result = await requestJson(`/fhir/r4/${type}/${encodeURIComponent(id)}`);
  if (!result || result.resourceType !== type || String(result.id) !== id) throw new HttpError(502, 'FHIR_INVALID_RESPONSE', 'FHIR service returned an invalid resource');
  return result as FhirResource;
}
