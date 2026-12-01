'use client';

import { LogOut, Menu, ShieldCheck, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { api, clearSession, getSession } from '@/lib/api';
import { roleLabels, visibleNav } from '@/lib/roles';
import { iconMap } from './icons';

export function AppShell({ children }: { children: React.ReactNode }) {
  const router = useRouter(); const pathname = usePathname(); const [session, setSession] = useState(getSession()); const [open, setOpen] = useState(false);
  useEffect(() => { if (!session) router.replace('/login'); const onExpired = () => { setSession(null); router.replace('/login'); }; window.addEventListener('medicore:session-expired', onExpired); return () => window.removeEventListener('medicore:session-expired', onExpired); }, [router, session]);
  if (!session) return <div className="flex min-h-screen items-center justify-center text-sm text-slate-500">Checking session…</div>;
  const currentSession = session;
  const items = visibleNav(currentSession.user.role);
  async function logout() { try { await api.logout(currentSession.refreshToken); } finally { clearSession(); router.replace('/login'); } }
  return <div className="min-h-screen bg-[#f6f9fc]"><aside className={`fixed inset-y-0 left-0 z-30 w-72 border-r border-slate-200 bg-white p-5 transition-transform lg:translate-x-0 ${open ? 'translate-x-0' : '-translate-x-full'}`}><div className="flex items-center justify-between"><Link href="/dashboard" className="flex items-center gap-3"><div className="rounded-xl bg-brand-600 px-2.5 py-2 text-white"><ShieldCheck size={20} /></div><span className="font-bold text-slate-900">MediCore</span></Link><button className="lg:hidden" onClick={() => setOpen(false)} aria-label="Close navigation"><X size={20} /></button></div><div className="mt-10 space-y-1">{items.map((item) => { const Icon = iconMap[item.icon as keyof typeof iconMap]; const active = pathname === item.href; return <Link key={item.href} href={item.href} onClick={() => setOpen(false)} className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium ${active ? 'bg-brand-50 text-brand-700' : 'text-slate-600 hover:bg-slate-50'}`}><Icon size={18} />{item.label}</Link>; })}</div><div className="absolute bottom-5 left-5 right-5 rounded-xl bg-slate-50 p-3 text-xs text-slate-500"><p className="font-semibold text-slate-700">Demo environment</p><p className="mt-1">Synthetic records only</p></div></aside><div className="lg:pl-72"><header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-slate-200 bg-white/90 px-5 backdrop-blur lg:px-8"><button className="lg:hidden" onClick={() => setOpen(true)} aria-label="Open navigation"><Menu size={22} /></button><div className="hidden text-sm text-slate-500 sm:block">Hospital operations workspace</div><div className="ml-auto flex items-center gap-3"><div className="text-right"><p className="text-sm font-semibold text-slate-800">{session.user.email}</p><p className="text-xs text-slate-500">{roleLabels[session.user.role]}</p></div><button onClick={logout} className="rounded-xl p-2 text-slate-500 hover:bg-slate-100" aria-label="Sign out"><LogOut size={18} /></button></div></header><main className="mx-auto max-w-7xl p-5 lg:p-8">{children}</main></div></div>;
}
