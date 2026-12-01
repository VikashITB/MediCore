'use client';

import { Search, UserRound } from 'lucide-react';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api, getSession } from '@/lib/api';
import { EmptyState, ErrorState, LoadingState } from '@/components/States';

export default function PatientsPage() {
  const session = getSession(); const [id, setId] = useState(''); const [searchId, setSearchId] = useState('');
  const patient = useQuery({ queryKey: ['patient', searchId], queryFn: () => api.patient(searchId), enabled: Boolean(searchId) });
  if (!session) return null;
  return <div className="space-y-7"><div><h1 className="text-3xl font-bold text-slate-900">Patients</h1><p className="mt-2 text-sm text-slate-500">Look up a patient record when you have an authorized record identifier.</p></div><div className="card"><form className="flex flex-col gap-3 sm:flex-row" onSubmit={(event) => { event.preventDefault(); setSearchId(id.trim()); }}><div className="relative flex-1"><Search className="absolute left-3 top-3 text-slate-400" size={17} /><input className="field pl-10" placeholder="Enter patient UUID" value={id} onChange={(event) => setId(event.target.value)} /></div><button className="button-primary"><Search size={16} className="mr-2" />Search record</button></form><p className="mt-3 text-xs text-slate-500">The backend currently provides authorized record lookup, not a patient-directory listing endpoint.</p></div>{patient.isLoading && <LoadingState />}{patient.isError && <ErrorState message={patient.error.message} />}{patient.isSuccess && patient.data.patient && <div className="card"><div className="flex items-start gap-4"><div className="rounded-2xl bg-brand-50 p-3 text-brand-600"><UserRound /></div><div><h2 className="text-xl font-bold text-slate-900">{patient.data.patient.first_name} {patient.data.patient.last_name}</h2><p className="text-sm text-slate-500">{patient.data.patient.medical_record_number}</p></div></div><dl className="mt-6 grid gap-4 border-t border-slate-100 pt-5 sm:grid-cols-2"><Info label="Date of birth" value={patient.data.patient.date_of_birth} /><Info label="Sex" value={patient.data.patient.sex ?? 'Not recorded'} /><Info label="Phone" value={patient.data.patient.phone ?? 'Not recorded'} /><Info label="Email" value={patient.data.patient.email ?? 'Not recorded'} /></dl></div>}{patient.isSuccess && !patient.data.patient && <EmptyState title="No record found" description="The requested patient record was not returned." />}</div>;
}
function Info({ label, value }: { label: string; value: string }) { return <div><dt className="label">{label}</dt><dd className="mt-1 text-sm font-medium text-slate-800">{value}</dd></div>; }
