'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { HeartPulse, LockKeyhole, Mail } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { api, saveSession } from '@/lib/api';

const loginSchema = z.object({ email: z.string().email('Enter a valid email address'), password: z.string().min(1, 'Password is required') });
type LoginValues = z.infer<typeof loginSchema>;

export default function LoginPage() {
  const router = useRouter(); const [serverError, setServerError] = useState('');
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<LoginValues>({ resolver: zodResolver(loginSchema) });
  async function submit(values: LoginValues) { setServerError(''); try { const session = await api.login(values.email, values.password); saveSession(session); router.replace('/dashboard'); } catch (error) { setServerError(error instanceof Error ? error.message : 'Unable to sign in'); } }
  return <main className="flex min-h-screen items-center justify-center bg-gradient-to-br from-brand-50 via-white to-slate-100 px-4 py-10"><section className="w-full max-w-md"><div className="mb-8 flex items-center gap-3"><div className="rounded-2xl bg-brand-600 p-3 text-white"><HeartPulse size={26} /></div><div><p className="text-xl font-bold text-slate-900">MediCore</p><p className="text-sm text-slate-500">Hospital operations workspace</p></div></div><div className="card"><h1 className="text-2xl font-bold text-slate-900">Welcome back</h1><p className="mt-2 text-sm text-slate-500">Sign in to continue to your role-aware workspace.</p><form onSubmit={handleSubmit(submit)} className="mt-7 space-y-5" noValidate><div><label className="label" htmlFor="email">Email</label><div className="relative"><Mail className="absolute left-3 top-3 text-slate-400" size={17} /><input id="email" type="email" autoComplete="username" className="field pl-10" placeholder="you@medicore.test" {...register('email')} /></div>{errors.email && <p className="mt-1 text-xs text-red-600">{errors.email.message}</p>}</div><div><label className="label" htmlFor="password">Password</label><div className="relative"><LockKeyhole className="absolute left-3 top-3 text-slate-400" size={17} /><input id="password" type="password" autoComplete="current-password" className="field pl-10" {...register('password')} /></div>{errors.password && <p className="mt-1 text-xs text-red-600">{errors.password.message}</p>}</div>{serverError && <div role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{serverError}</div>}<button className="button-primary w-full" disabled={isSubmitting}>{isSubmitting ? 'Signing in…' : 'Sign in'}</button></form></div><p className="mt-5 text-center text-xs text-slate-500">Synthetic demonstration environment · secure access required</p></section></main>;
}
