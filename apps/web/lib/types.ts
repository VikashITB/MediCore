export type Role = 'admin' | 'doctor' | 'nurse' | 'receptionist' | 'lab_technician' | 'billing_staff' | 'patient';

export interface SessionUser { id: string; role: Role; email: string; }
export interface Session { accessToken: string; refreshToken: string; user: SessionUser; }
export interface ApiError { error?: { code?: string; message?: string; requestId?: string }; }
export interface Appointment { id: string; patient_id: string; provider_id: string; department_id: string; status: string; reason: string; starts_at: string; ends_at: string; }
export interface Provider { id: string; department_id: string; specialty: string; first_name: string; last_name: string; }
export interface Patient { id: string; medical_record_number: string; first_name: string; last_name: string; date_of_birth: string; sex?: string; phone?: string; email?: string; }
export interface Encounter { id: string; patient_id: string; provider_id: string; status: string; clinical_summary?: string; started_at: string; }
export interface LabOrder { id: string; patient_id: string; test_name: string; priority: string; status: string; ordered_at: string; has_final_result?: boolean; has_corrected_result?: boolean; }
export interface Prescription { id: string; patient_id: string; medication_name: string; dose: string; route: string; frequency: string; status: string; start_date: string; end_date?: string; }
export interface LabResult { id: string; result_value: string; units?: string; reference_range?: string; status: string; resulted_at: string; }
