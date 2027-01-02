'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { KeyRound } from 'lucide-react';

export default function ForgotPasswordPage() {
  const [form, setForm] = useState({ username: '', recoveryCode: '', newPassword: '', confirmPassword: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [complete, setComplete] = useState(false);

  async function recover(event: FormEvent) {
    event.preventDefault();
    setError('');
    if (form.newPassword !== form.confirmPassword) { setError('New passwords do not match.'); return; }
    setBusy(true);
    try {
      const response = await fetch('/api/auth/recover-password', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not reset your password.');
      setForm({ username: '', recoveryCode: '', newPassword: '', confirmPassword: '' });
      setComplete(true);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Connection error. Please try again.');
    } finally { setBusy(false); }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#F7F7F2] px-4 py-10">
      <section className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-7 shadow-lg">
        <KeyRound className="mb-4 h-9 w-9 text-[#BC2229]" aria-hidden="true" />
        <h1 className="text-2xl font-bold text-zinc-900">Reset your password</h1>
        {complete ? (
          <div role="status" className="mt-5 space-y-4">
            <p>Your password has been reset and previous sessions have been signed out.</p>
            <p className="text-sm text-zinc-600">Sign in with your new password, then open Account recovery to save a new recovery code.</p>
            <Link href="/login" className="inline-block rounded-lg bg-[#BC2229] px-5 py-3 font-semibold text-white">Back to sign in</Link>
          </div>
        ) : (
          <>
            <p className="mt-2 text-sm text-zinc-600">Use the private recovery code you saved for this account, or a temporary code issued by your administrator. No email is required.</p>
            {error && <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
            <form onSubmit={recover} className="mt-6 space-y-4">
              <label className="block text-sm font-semibold">Username
                <input required autoComplete="username" maxLength={100} value={form.username}
                  onChange={e => setForm({ ...form, username: e.target.value })}
                  className="mt-1 block w-full rounded-lg border border-zinc-300 p-3 font-normal" />
              </label>
              <label className="block text-sm font-semibold">Recovery code
                <input required type="password" autoComplete="off" spellCheck={false} maxLength={100}
                  placeholder="DKR-…" value={form.recoveryCode} onChange={e => setForm({ ...form, recoveryCode: e.target.value })}
                  className="mt-1 block w-full rounded-lg border border-zinc-300 p-3 font-normal" />
              </label>
              <label className="block text-sm font-semibold">New password
                <input required type="password" autoComplete="new-password" minLength={12} maxLength={72}
                  value={form.newPassword} onChange={e => setForm({ ...form, newPassword: e.target.value })}
                  className="mt-1 block w-full rounded-lg border border-zinc-300 p-3 font-normal" />
              </label>
              <label className="block text-sm font-semibold">Confirm new password
                <input required type="password" autoComplete="new-password" minLength={12} maxLength={72}
                  value={form.confirmPassword} onChange={e => setForm({ ...form, confirmPassword: e.target.value })}
                  className="mt-1 block w-full rounded-lg border border-zinc-300 p-3 font-normal" />
              </label>
              <p className="text-xs text-zinc-500">Use at least 12 characters with uppercase, lowercase, a number and a special character.</p>
              <button disabled={busy} className="w-full rounded-lg bg-[#BC2229] p-3 font-semibold text-white disabled:opacity-60">{busy ? 'Resetting password…' : 'Reset password'}</button>
            </form>
            <div className="mt-5 rounded-lg bg-zinc-50 p-3 text-sm text-zinc-600">
              <strong className="text-zinc-800">No recovery code?</strong> Contact the person who manages your Daksina server. They must verify your identity before issuing a code.
            </div>
            <Link href="/login" className="mt-5 inline-block text-sm font-semibold text-[#BC2229] hover:underline">Back to sign in</Link>
          </>
        )}
      </section>
    </main>
  );
}
