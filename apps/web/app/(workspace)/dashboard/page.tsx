'use client';

import { CalendarClock, CheckCircle2, ClipboardList, UsersRound } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { api, getSession } from '@/lib/api';
import { Badge } from '@/components/Badge';
import { EmptyState, ErrorState, LoadingState } from '@/components/States';
import { roleLabels } from '@/lib/roles';

export default function DashboardPage() {
  const session = getSession();
  const canViewAppointments = Boolean(session && !['billing_staff', 'lab_technician'].includes(session.user.role));
  const appointments = useQuery({ queryKey: ['appointments', 'overview'], queryFn: () => api.appointments('?page=1&pageSize=5'), enabled: canViewAppointments });
  if (!session) return null;
  const rows = appointments.data?.data ?? [];
  return <div className="space-y-7"><div><p className="text-sm font-medium text-brand-600">Good to see you</p><h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-900">Overview</h1><p className="mt-2 text-sm text-slate-500">A focused view of today’s operational work for your {roleLabels[session.user.role].toLowerCase()} workspace.</p></div><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"><Stat icon={<CalendarClock />} label="Appointments shown" value={appointments.data?.pagination.total ?? '—'} /><Stat icon={<CheckCircle2 />} label="Backend status" value={appointments.isSuccess ? 'Connected' : 'Checking'} /><Stat icon={<UsersRound />} label="Patient directory" value="Unavailable" /><Stat icon={<ClipboardList />} label="Clinical insights" value="Restricted" /></div><section className="grid gap-5 xl:grid-cols-[1.6fr_1fr]"><div className="space-y-4"><div className="flex items-center justify-between"><div><h2 className="text-lg font-bold text-slate-900">Recent appointments</h2><p className="text-sm text-slate-500">Live records from the scheduling API.</p></div><a href="/appointments" className="text-sm font-semibold text-brand-600">View all</a></div>{appointments.isLoading && <LoadingState />}{appointments.isError && <ErrorState message={appointments.error.message} />}{appointments.isSuccess && !rows.length && <EmptyState title="No appointments available" description="There are no appointments visible to this account." />}{rows.length > 0 && <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white"><div className="divide-y divide-slate-100">{rows.map((item) => <div key={item.id} className="flex items-center justify-between gap-4 p-4"><div><p className="font-semibold text-slate-800">{item.reason}</p><p className="mt-1 text-xs text-slate-500">{new Date(item.starts_at).toLocaleString()}</p></div><Badge value={item.status} /></div>)}</div></div>}</div><div className="card"><h2 className="font-bold text-slate-900">Workspace notes</h2><ul className="mt-4 space-y-3 text-sm text-slate-600"><li>Patient directory metrics are unavailable because the backend does not expose a patient-list endpoint.</li><li>Financial summaries are unavailable until invoice endpoints are implemented.</li><li>All displayed operational records come from the authenticated API.</li></ul></div></section></div>;
}
function Stat({ icon, label, value }: { icon: React.ReactNode; label: string; value: React.ReactNode }) { return <div className="card"><div className="flex items-center justify-between"><div className="rounded-xl bg-brand-50 p-2.5 text-brand-600">{icon}</div><span className="text-2xl font-bold text-slate-900">{value}</span></div><p className="mt-4 text-sm text-slate-500">{label}</p></div>; }
