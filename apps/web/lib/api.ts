import type { ApiError, Appointment, Patient, Provider, Session } from './types';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:4000';
const SESSION_KEY = 'medicore.session';

export function getSession(): Session | null {
  if (typeof window === 'undefined') return null;
  try { const raw = window.sessionStorage.getItem(SESSION_KEY); return raw ? JSON.parse(raw) as Session : null; } catch { return null; }
}
export function saveSession(session: Session): void { window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(session)); }
export function clearSession(): void { window.sessionStorage.removeItem(SESSION_KEY); }

async function parseResponse<T>(response: Response): Promise<T> {
  const body = await response.json().catch(() => ({}));
  if (!response.ok) { const error = body as ApiError; throw new Error(error.error?.message ?? 'The request could not be completed'); }
  return body as T;
}

export async function apiRequest<T>(path: string, init: RequestInit = {}, retry = true): Promise<T> {
  const session = getSession();
  const headers = new Headers(init.headers);
  headers.set('Content-Type', 'application/json');
  if (session?.accessToken) headers.set('Authorization', `Bearer ${session.accessToken}`);
  const response = await fetch(`${API_BASE}${path}`, { ...init, headers });
  if (response.status === 401 && retry && session?.refreshToken) {
    try {
      const refreshed = await fetch(`${API_BASE}/api/auth/refresh`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refreshToken: session.refreshToken }) });
      if (refreshed.ok) { const next = await refreshed.json() as Session; saveSession(next); return apiRequest<T>(path, init, false); }
    } catch { /* fall through to the original auth error */ }
    clearSession();
    if (typeof window !== 'undefined') window.dispatchEvent(new Event('medicore:session-expired'));
  }
  return parseResponse<T>(response);
}

export const api = {
  login: (email: string, password: string) => apiRequest<Session>('/api/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }, false),
  logout: (refreshToken: string) => apiRequest<void>('/api/auth/logout', { method: 'POST', body: JSON.stringify({ refreshToken }) }, false),
  appointments: (query = '') => apiRequest<{ data: Appointment[]; pagination: { total: number } }>(`/api/appointments${query}`),
  providers: () => apiRequest<{ providers: Provider[] }>('/api/providers'),
  createAppointment: (body: Record<string, string>) => apiRequest<{ appointment: Appointment }>('/api/appointments', { method: 'POST', body: JSON.stringify(body) }),
  cancelAppointment: (id: string) => apiRequest<{ appointment: Appointment }>(`/api/appointments/${id}/cancel`, { method: 'PATCH' }),
  checkIn: (id: string) => apiRequest<{ appointment: Appointment }>(`/api/appointments/${id}/check-in`, { method: 'PATCH' }),
  updateAppointmentStatus: (id: string, status: string) => apiRequest<{ appointment: Appointment }>(`/api/appointments/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  patient: (id: string) => apiRequest<{ patient: Patient }>(`/api/patients/${id}`),
  clinical: (id: string) => apiRequest(`/api/patients/${id}/clinical`),
  encounter: (id: string) => apiRequest<{ encounter: import('./types').Encounter }>(`/api/encounters/${id}`),
  updateEncounterStatus: (id: string, status: string) => apiRequest(`/api/encounters/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  updateEncounterNotes: (id: string, clinicalSummary: string) => apiRequest(`/api/encounters/${id}/notes`, { method: 'PATCH', body: JSON.stringify({ clinicalSummary }) }),
  prescriptions: (query = '') => apiRequest<{ data: import('./types').Prescription[] }>(`/api/prescriptions${query}`),
  createPrescription: (body: Record<string, string>) => apiRequest(`/api/prescriptions`, { method: 'POST', body: JSON.stringify(body) }),
  labOrders: (query = '') => apiRequest<{ data: import('./types').LabOrder[]; pagination: { total: number } }>(`/api/lab-orders${query}`),
  updateLabStatus: (id: string, status: string) => apiRequest(`/api/lab-orders/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  addLabResult: (id: string, body: Record<string, string>) => apiRequest(`/api/lab-orders/${id}/results`, { method: 'POST', body: JSON.stringify(body) }),
  labResults: (id: string) => apiRequest<{ results: import('./types').LabResult[] }>(`/api/lab-orders/${id}/results`),
};
