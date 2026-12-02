export type FhirResourceType = 'Patient' | 'Appointment' | 'Encounter' | 'Observation';

export interface FhirReference { reference: string; display?: string; }
export interface FhirResource { resourceType: FhirResourceType; id: string; [key: string]: unknown; }
export interface FhirBundleEntry { resource: FhirResource; }

export function fhirReference(type: string, id: string, display?: string): FhirReference {
  return display ? { reference: `${type}/${id}`, display } : { reference: `${type}/${id}` };
}
