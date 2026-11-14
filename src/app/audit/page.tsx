'use client';

import React, { useState, useEffect } from 'react';
import { AppShell } from '@/components/layout/AppShell';
import {
  ShieldAlert,
  ShieldCheck,
  Clock,
  History,
  Lock,
  FileCheck,
  HardDrive,
  CheckCircle2,
  AlertCircle,
  Database,
} from 'lucide-react';

export default function AuditRetentionPage() {
  const [logs, setLogs] = useState<any[]>([]);
  const [policies, setPolicies] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchAuditData = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/audit');
      if (res.ok) {
        const data = await res.json();
        setLogs(data.logs || []);
        setPolicies(data.policies || []);
      }
    } catch {
      // Ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAuditData();
  }, []);

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <h1 className="text-2xl font-black text-[#424143] md:text-3xl">Audit & 5-Year Data Retention</h1>
            <p className="mt-1 text-sm text-zinc-500">
              Daksina Techno Fab • Statutory record compliance, legal holds, and immutable audit trail
            </p>
          </div>

          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-800 border border-emerald-200">
              <ShieldCheck className="h-4 w-4" />
              <span>Retention Active: Min 5 Years</span>
            </span>
          </div>
        </div>

        {/* Retention Policy Status Grid */}
        <div>
          <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-500 mb-3 flex items-center gap-2">
            <Database className="h-4 w-4 text-[#BC2229]" />
            <span>Statutory Retention Classifications</span>
          </h2>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {policies.map((p) => (
              <div key={p.id} className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-xs uppercase tracking-wider text-zinc-700">
                    {p.recordType.replace(/_/g, ' ')}
                  </span>
                  <span className="rounded bg-zinc-900 px-2 py-0.5 text-xs font-black text-white font-mono">
                    {p.retentionYears} Years
                  </span>
                </div>
                <p className="mt-2 text-xs text-zinc-500 leading-relaxed">{p.description}</p>
                <div className="mt-3 flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700 border-t border-zinc-100 pt-2">
                  <Lock className="h-3 w-3" />
                  <span>Permanent Purge Blocked by Policy</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Audit Compliance Notice */}
        <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4 text-xs text-zinc-600 flex items-start gap-3">
          <ShieldAlert className="h-5 w-5 text-[#BC2229] shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-bold text-[#424143]">
              Immutable Audit Integrity Architecture
            </p>
            <p>
              Every consequential mutation — including attendance reviews, supervisory corrections, budget revisions, leave decisions, salary structure updates, and disbursement allocations — is permanently committed to PostgreSQL with actor identity, UTC timestamp, and mandatory justification reason.
            </p>
            <p className="font-semibold text-zinc-700">
              *Under security policy, no user interface or API endpoint is exposed to modify or purge audit entries.
            </p>
          </div>
        </div>

        {/* Audit Logs Table */}
        <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-sm">
          <div className="border-b border-zinc-200 bg-[#2A2A2B] px-6 py-4 text-white flex items-center justify-between">
            <h2 className="text-sm font-bold uppercase tracking-wider">Immutable System Audit Trail</h2>
            <span className="text-xs text-zinc-400 font-mono">{logs.length} Events Logged</span>
          </div>

          {loading ? (
            <div className="flex h-48 items-center justify-center">
              <div className="h-8 w-8 animate-spin rounded-full border-4 border-[#BC2229] border-t-transparent" />
            </div>
          ) : logs.length === 0 ? (
            <div className="p-12 text-center text-sm text-zinc-500">
              No audit logs recorded yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-zinc-200 bg-zinc-50 text-xs font-bold uppercase tracking-wider text-zinc-600">
                  <tr>
                    <th className="px-6 py-3">Timestamp (UTC)</th>
                    <th className="px-4 py-3">Actor</th>
                    <th className="px-4 py-3">Action</th>
                    <th className="px-4 py-3">Target Entity</th>
                    <th className="px-4 py-3">Reason / Justification</th>
                    <th className="px-4 py-3">Audit Retention</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200 text-xs">
                  {logs.map((log) => (
                    <tr key={log.id} className="hover:bg-zinc-50">
                      <td className="px-6 py-3 font-mono text-zinc-600">
                        {new Date(log.createdAt).toLocaleString()}
                      </td>
                      <td className="px-4 py-3 font-semibold text-zinc-800">
                        {log.actorName}
                      </td>
                      <td className="px-4 py-3">
                        <span className="inline-flex rounded bg-zinc-100 px-2 py-0.5 font-mono text-[10px] font-bold text-[#BC2229]">
                          {log.action}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono text-zinc-600">
                        {log.entityType} ({log.entityId?.substring(0, 8)}...)
                      </td>
                      <td className="px-4 py-3 text-zinc-700 max-w-sm font-medium">
                        {log.reason}
                      </td>
                      <td className="px-4 py-3 font-mono text-zinc-500 text-[11px]">
                        Until {log.retentionUntil || '2036-12-31'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
