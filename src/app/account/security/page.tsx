'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { AppShell } from '@/components/layout/AppShell';

interface RecoveryStatus { username: string; hasRecoveryCode: boolean; expiresAt: string | null }
interface IssuedCode { username: string; code: string; expiresAt: string }

export default function AccountSecurityPage() {
  const [status, setStatus] = useState<RecoveryStatus | null>(null);
  const [password, setPassword] = useState('');
  const [issued, setIssued] = useState<IssuedCode | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch('/api/auth/recovery-code').then(async response => {
      if (!response.ok) throw new Error('Could not load account recovery. Please sign in again.');
      setStatus(await response.json());
    }).catch(failure => setError(failure.message));
  }, []);

  async function generate(event: FormEvent) {
    event.preventDefault();
    setBusy(true); setError(''); setIssued(null);
    try {
      const response = await fetch('/api/auth/recovery-code', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ currentPassword: password }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not create a recovery code.');
      setIssued(result);
      setStatus({ username: result.username, hasRecoveryCode: true, expiresAt: result.expiresAt });
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Connection error. Please try again.');
    } finally { setPassword(''); setBusy(false); }
  }

  function download() {
    if (!issued) return;
    const contents = [
      'Daksina account recovery', 'Username: ' + issued.username, 'Recovery code: ' + issued.code,
      'Expires: ' + issued.expiresAt, '',
      'Keep this file private. This single-use code can reset the password for this account.',
      'Use Forgot password on your Daksina login screen.',
      'A password change or a replacement code makes this code invalid.',
    ].join('\n');
    const url = URL.createObjectURL(new Blob([contents], { type: 'text/plain' }));
    const link = document.createElement('a');
    link.href = url; link.download = 'daksina-recovery-code.txt'; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <AppShell>
      <section className="max-w-xl rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
        <h1 className="text-2xl font-bold">Account recovery</h1>
        <p className="mt-2 text-sm text-zinc-600">Save a private recovery code so you can reset a forgotten password without email or administrator help.</p>
        {status && <p className="mt-4 text-sm"><strong>{status.username}</strong>: {status.hasRecoveryCode
          ? 'A recovery code is available until ' + new Date(status.expiresAt!).toLocaleDateString() + '.'
          : 'No valid recovery code saved yet.'}</p>}
        {error && <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
        {issued ? (
          <div role="status" className="mt-5 space-y-4 rounded-xl border border-amber-300 bg-amber-50 p-4">
            <h2 className="font-bold">Save this code now</h2>
            <p className="text-sm">It is shown only once. Anyone with it can reset this account’s password. Store it in your password manager or another private place.</p>
            <code className="block break-all rounded-lg bg-white p-3 text-sm">{issued.code}</code>
            <button onClick={download} className="rounded-lg bg-[#BC2229] px-4 py-2 font-semibold text-white">Download recovery code</button>
            <button onClick={() => setIssued(null)} className="ml-3 rounded-lg border border-zinc-300 px-4 py-2 text-sm font-semibold">I saved it</button>
          </div>
        ) : (
          <form onSubmit={generate} className="mt-6 space-y-4">
            <label className="block text-sm font-semibold">Current password
              <input required type="password" autoComplete="current-password" maxLength={256} value={password}
                onChange={e => setPassword(e.target.value)} className="mt-1 block w-full rounded-lg border border-zinc-300 p-3 font-normal" />
            </label>
            <p className="text-sm text-zinc-600">Creating a new code replaces the previous one. Each code can be used once, expires after one year, and becomes invalid when your password changes.</p>
            <button disabled={busy || !status} className="rounded-lg bg-[#BC2229] px-5 py-3 font-semibold text-white disabled:opacity-60">
              {busy ? 'Creating…' : status?.hasRecoveryCode ? 'Replace recovery code' : 'Create recovery code'}
            </button>
          </form>
        )}
      </section>
    </AppShell>
  );
}
