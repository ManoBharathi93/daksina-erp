'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Shield, KeyRound, User, ArrowRight, AlertCircle } from 'lucide-react';

export default function LoginPage() {
  const router = useRouter();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier, password }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error || 'Authentication failed. Please check credentials.');
        setLoading(false);
        return;
      }

      // AppShell opens a non-dismissible change-password dialog when the
      // server marks temporary/reset credentials as requiring replacement.
      const defaultRoute = data.user.role === 'employee'
        ? '/attendance'
        : data.user.role === 'supervisor'
          ? '/attendance/review'
          : data.user.role === 'customer_client'
            ? '/projects'
            : '/dashboard';
      router.push(defaultRoute);
    } catch {
      setError('Network connection error. Ensure local server or Docker container is running.');
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F7F7F2] p-4">
      <div className="w-full max-w-md">
        {/* Brand Card */}
        <div className="overflow-hidden rounded-2xl bg-white shadow-xl border border-zinc-200">
          {/* Header Banner */}
          <div className="bg-[#2A2A2B] px-8 py-8 text-center text-white relative">
            <div className="mx-auto mb-4 flex h-20 w-20 items-center justify-center rounded-2xl bg-white p-2 shadow-lg">
              <img src="/branding/logo.svg" alt="Daksina Techno Fab" className="h-full w-full object-contain" />
            </div>
            <h1 className="text-xl font-black tracking-wider text-white">DAKSINA TECHNO FAB</h1>
            <p className="mt-1 text-xs font-semibold tracking-widest text-[#F89F35]">
              OPERATIONS & FINANCIAL SYSTEMS
            </p>
            <div className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-zinc-800/80 px-3 py-1 text-[11px] text-zinc-300">
              <Shield className="h-3.5 w-3.5 text-[#F89F35]" />
              <span>Production Portal • Chennai Main Plant</span>
            </div>
          </div>

          {/* Form Area */}
          <div className="p-8">
            {error && (
              <div className="mb-6 flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-[#BC2229]">
                <AlertCircle className="h-5 w-5 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-5">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#424143]">
                  Employee Code / Username
                </label>
                <div className="relative mt-2">
                  <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-zinc-400">
                    <User className="h-5 w-5" />
                  </div>
                  <input
                    type="text"
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="e.g. DTF-001 or admin"
                    className="block w-full rounded-lg border border-zinc-300 bg-white py-3 pl-11 pr-4 text-sm font-medium text-zinc-900 placeholder-zinc-400 focus:border-[#BC2229] focus:outline-none focus:ring-1 focus:ring-[#BC2229]"
                  />
                </div>
                <p className="mt-1 text-[11px] text-zinc-500">
                  Frontline staff can sign in directly using their DTF Employee ID.
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#424143]">
                  Password
                </label>
                <div className="relative mt-2">
                  <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-zinc-400">
                    <KeyRound className="h-5 w-5" />
                  </div>
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
                    className="block w-full rounded-lg border border-zinc-300 bg-white py-3 pl-11 pr-4 text-sm font-medium text-zinc-900 placeholder-zinc-400 focus:border-[#BC2229] focus:outline-none focus:ring-1 focus:ring-[#BC2229]"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#BC2229] py-3.5 text-sm font-bold text-white shadow-md hover:bg-[#A71D23] focus:outline-none focus:ring-2 focus:ring-[#BC2229] focus:ring-offset-2 transition disabled:opacity-70"
              >
                {loading ? (
                  <span>Verifying Credentials...</span>
                ) : (
                  <>
                    <span>Sign In to System</span>
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </form>
            <div className="mt-5 text-center">
              <Link href="/forgot-password" className="text-sm font-semibold text-[#BC2229] hover:underline">Forgot password?</Link>
            </div>
          </div>
        </div>

        {/* System Footer */}
        <div className="mt-6 text-center"><Link href="/" className="text-sm font-semibold text-[#BC2229] hover:underline">← Back to Daksina Techno Fab</Link></div>
        <p className="mt-6 text-center text-xs text-zinc-500">
          Deterministic Rule Engine • Zero Third-Party Cloud Dependency • 5-Year Data Retention
        </p>
      </div>
    </div>
  );
}
