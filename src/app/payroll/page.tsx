'use client';

import React, { useState, useEffect } from 'react';
import { AppShell } from '@/components/layout/AppShell';
import Link from 'next/link';
import { WorkflowSteps } from '@/components/workspace/WorkspaceUI';
import {
  Banknote,
  Calendar,
  CheckCircle2,
  Clock,
  ArrowRight,
  PlusCircle,
  AlertCircle,
  ShieldCheck,
  Pencil,
  XCircle,
} from 'lucide-react';

export default function PayrollPeriodsPage() {
  const [periods, setPeriods] = useState<any[]>([]);
  const [view, setView] = useState('periods');
  const [role, setRole] = useState('');
  useEffect(() => { fetch('/api/auth/me').then(r => r.json()).then(data => setRole(data.user?.role || '')).catch(() => {}); }, []);
  const canCreate = ['owner_admin', 'hr_manager', 'payroll_manager'].includes(role);
  const canManageAdvances = ['owner_admin', 'hr_manager', 'payroll_manager', 'accountant'].includes(role);
  const [loading, setLoading] = useState(true);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [month, setMonth] = useState(new Date().getMonth() + 1);
  const [year, setYear] = useState(new Date().getFullYear());
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [employees, setEmployees] = useState<any[]>([]);
  const [payReadinessKnown, setPayReadinessKnown] = useState(false);
  const employeesMissingPay = employees.filter((employee) => employee.employmentStatus === 'active' && !employee.salaryStructure?.id);
  const [advances, setAdvances] = useState<any[]>([]);
  const [editingAdvanceId, setEditingAdvanceId] = useState<string | null>(null);
  const [advanceForm, setAdvanceForm] = useState({
    employeeId: '',
    advanceDate: new Date().toISOString().split('T')[0],
    frequency: 'one_time',
    amount: '',
    notes: '',
  });

  const fetchPeriods = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/payroll');
      if (res.ok) {
        const data = await res.json();
        setPeriods(data.periods || []);
      }
    } catch {
      setErrorMsg('Could not load payroll. Please refresh and try again.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPeriods();
    void Promise.all([
      fetch('/api/employees').then((res) => res.ok ? res.json() : null),
      fetch('/api/payroll/advances').then((res) => res.ok ? res.json() : null),
    ]).then(([employeeData, advanceData]) => {
      setPayReadinessKnown(Boolean(employeeData?.employees));
      setEmployees(employeeData?.employees || advanceData?.employees || []);
      setAdvances(advanceData?.advances || []);
    });
  }, []);

  const refreshAdvances = async () => {
    const res = await fetch('/api/payroll/advances');
    if (res.ok) setAdvances((await res.json()).advances || []);
  };

  const saveAdvance = async (event: React.FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/payroll/advances', {
        method: editingAdvanceId ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...advanceForm, id: editingAdvanceId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save advance.');
      setEditingAdvanceId(null);
      setAdvanceForm({ employeeId: '', advanceDate: new Date().toISOString().split('T')[0], frequency: 'one_time', amount: '', notes: '' });
      await refreshAdvances();
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : 'Failed to save advance.');
    } finally {
      setSubmitting(false);
    }
  };

  const editAdvance = (entry: any) => {
    setEditingAdvanceId(entry.advance.id);
    setAdvanceForm({
      employeeId: entry.advance.employeeId,
      advanceDate: entry.advance.advanceDate,
      frequency: entry.advance.frequency,
      amount: entry.advance.amount,
      notes: entry.advance.notes || '',
    });
  };

  const cancelAdvance = async (id: string) => {
    setErrorMsg(null);
    const res = await fetch('/api/payroll/advances', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, status: 'cancelled' }),
    });
    const data = await res.json();
    if (!res.ok) setErrorMsg(data.error || 'Failed to cancel advance.');
    else await refreshAdvances();
  };

  const handleCreatePeriod = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);

    try {
      const res = await fetch('/api/payroll', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ month, year }),
      });

      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Failed to create payroll period.');
      } else {
        setShowCreateModal(false);
        fetchPeriods();
      }
    } catch {
      setErrorMsg('Network error.');
    } finally {
      setSubmitting(false);
    }
  };

  const formatINR = (val: string | number) => {
    const num = Number(val) || 0;
    return '₹' + num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };

  const monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
  ];

  const getStatusBadge = (status: string) => {
    const colors: Record<string, string> = {
      draft: 'bg-zinc-100 text-zinc-700',
      calculated: 'bg-blue-100 text-blue-800',
      reviewed: 'bg-amber-100 text-amber-800',
      approved: 'bg-emerald-100 text-emerald-800',
      paid: 'bg-purple-100 text-purple-800',
      closed: 'bg-zinc-800 text-white',
    };
    return (
      <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold uppercase ${colors[status] || 'bg-zinc-100 text-zinc-700'}`}>
        {status}
      </span>
    );
  };

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <h1 className="text-2xl font-black text-[#424143] md:text-3xl">Payroll & advances</h1>
            <p className="mt-1 text-sm text-zinc-500">
              Prepare monthly pay, recover advances and keep a clear payment history.
            </p>
          </div>

          {canCreate && <button
            onClick={() => setShowCreateModal(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-[#BC2229] px-4 py-2.5 text-sm font-bold text-white shadow-md hover:bg-[#A71D23] transition"
          >
            <PlusCircle className="h-4 w-4" />
            <span>Create Pay Period</span>
          </button>}
        </div>

        <WorkflowSteps steps={['Record attendance & advances', 'Calculate and review pay', 'Approve', 'Record payments']} />
        {canCreate && payReadinessKnown && employeesMissingPay.length > 0 && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
            <p className="font-bold">Before calculating payroll: {employeesMissingPay.length} active employee{employeesMissingPay.length === 1 ? '' : 's'} need pay details.</p>
            <p className="mt-1">Open Employees and set each person’s monthly salary or daily wage. An administrator or HR manager can save these rates.</p>
            <Link href="/employees" className="mt-2 inline-flex font-bold underline underline-offset-2">Open employees →</Link>
          </div>
        )}
        {errorMsg && !showCreateModal && <p role="alert" className="rounded-lg bg-red-50 p-4 text-sm text-red-700">{errorMsg}</p>}
        <div className="workspace-tabs" aria-label="Payroll views"><button aria-pressed={view === 'periods'} onClick={() => setView('periods')}>Pay periods & payments</button>{canManageAdvances && <button aria-pressed={view === 'advances'} onClick={() => setView('advances')}>Employee advances</button>}</div>
        {/* Employee advance ledger */}
        {view === 'advances' && canManageAdvances && (
        <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-sm">
          <div className="bg-[#2A2A2B] px-6 py-4 text-white">
            <h2 className="text-sm font-bold uppercase tracking-wider">Employee advances</h2>
            <p className="mt-1 text-xs text-zinc-400">Daily, weekly, and one-time advances are automatically recovered in the next payroll calculation.</p>
          </div>
          <form onSubmit={saveAdvance} className="grid gap-3 border-b border-zinc-200 p-4 md:grid-cols-6">
            <select aria-label="Advance employee" required disabled={Boolean(editingAdvanceId)} value={advanceForm.employeeId} onChange={(e) => setAdvanceForm({ ...advanceForm, employeeId: e.target.value })} className="rounded border border-zinc-300 p-2 text-sm md:col-span-2">
              <option value="">Select employee</option>
              {employees.map((employee) => <option key={employee.id} value={employee.id}>{employee.employeeCode} — {employee.firstName} {employee.lastName}</option>)}
            </select>
            <input aria-label="Advance date" required type="date" value={advanceForm.advanceDate} onChange={(e) => setAdvanceForm({ ...advanceForm, advanceDate: e.target.value })} className="rounded border border-zinc-300 p-2 text-sm" />
            <select aria-label="Advance frequency" value={advanceForm.frequency} onChange={(e) => setAdvanceForm({ ...advanceForm, frequency: e.target.value })} className="rounded border border-zinc-300 p-2 text-sm">
              <option value="daily">Daily</option><option value="weekly">Weekly</option><option value="one_time">One-time</option>
            </select>
            <input aria-label="Advance amount" required min="0.01" step="0.01" type="number" placeholder="Amount ₹" value={advanceForm.amount} onChange={(e) => setAdvanceForm({ ...advanceForm, amount: e.target.value })} className="rounded border border-zinc-300 p-2 text-sm" />
            <button disabled={submitting} className="rounded bg-[#BC2229] px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{editingAdvanceId ? 'Update' : 'Record Advance'}</button>
            <input aria-label="Advance notes" placeholder="Notes (optional)" value={advanceForm.notes} onChange={(e) => setAdvanceForm({ ...advanceForm, notes: e.target.value })} className="rounded border border-zinc-300 p-2 text-sm md:col-span-5" />
            {editingAdvanceId && <button type="button" onClick={() => { setEditingAdvanceId(null); setAdvanceForm({ employeeId: '', advanceDate: new Date().toISOString().split('T')[0], frequency: 'one_time', amount: '', notes: '' }); }} className="rounded border border-zinc-300 px-3 py-2 text-sm font-semibold">Stop editing</button>}
          </form>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-zinc-50 uppercase text-zinc-600"><tr><th className="px-4 py-3">Employee</th><th className="px-4 py-3">Date / Type</th><th className="px-4 py-3 text-right">Advance</th><th className="px-4 py-3 text-right">Recovered</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Actions</th></tr></thead>
              <tbody className="divide-y divide-zinc-100">
                {advances.length === 0 ? <tr><td colSpan={6} className="p-6 text-center text-zinc-500">No employee advances recorded.</td></tr> : advances.map((entry) => <tr key={entry.advance.id}>
                  <td className="px-4 py-3 font-bold">{entry.employee.employeeCode} — {entry.employee.firstName} {entry.employee.lastName}</td>
                  <td className="px-4 py-3">{entry.advance.advanceDate}<span className="ml-2 rounded bg-zinc-100 px-2 py-0.5 capitalize">{entry.advance.frequency.replace('_', ' ')}</span></td>
                  <td className="px-4 py-3 text-right font-bold">{formatINR(entry.advance.amount)}</td><td className="px-4 py-3 text-right text-emerald-700">{formatINR(entry.advance.recoveredAmount)}</td>
                  <td className="px-4 py-3 capitalize">{entry.advance.status.replace('_', ' ')}</td>
                  <td className="px-4 py-3"><div className="flex gap-2"><button disabled={entry.advance.status === 'recovered' || entry.advance.status === 'cancelled'} onClick={() => editAdvance(entry)} className="inline-flex items-center gap-1 font-bold text-blue-700 disabled:opacity-30"><Pencil className="h-3 w-3" /> Edit</button><button disabled={entry.advance.status === 'recovered' || entry.advance.status === 'cancelled'} onClick={() => void cancelAdvance(entry.advance.id)} className="inline-flex items-center gap-1 font-bold text-red-700 disabled:opacity-30"><XCircle className="h-3 w-3" /> Cancel</button></div></td>
                </tr>)}
              </tbody>
            </table>
          </div>
        </div>

        )}
        {/* Periods Table */}
        {view === 'periods' && (
        <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-sm">
          <div className="border-b border-zinc-200 bg-[#2A2A2B] px-6 py-4 text-white flex items-center justify-between">
            <h2 className="text-sm font-bold uppercase tracking-wider">Pay periods & payment history</h2>
            <span className="text-xs text-zinc-400">Open a period for payslips and individual payments</span>
          </div>

          {loading ? (
            <div className="flex h-48 items-center justify-center">
              <div className="h-8 w-8 animate-spin rounded-full border-4 border-[#BC2229] border-t-transparent" />
            </div>
          ) : periods.length === 0 ? (
            <div className="p-12 text-center text-sm text-zinc-500">
              No payroll periods created yet. Click "Create Pay Period" to initialize monthly cycle.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-zinc-200 bg-zinc-50 text-xs font-bold uppercase tracking-wider text-zinc-600">
                  <tr>
                    <th className="px-6 py-3">Pay Period</th>
                    <th className="px-4 py-3">Duration</th>
                    <th className="px-4 py-3 text-right">Gross Earnings</th>
                    <th className="px-4 py-3 text-right">Deductions</th>
                    <th className="px-4 py-3 text-right">Net Payable</th>
                    <th className="px-4 py-3 text-right">Paid</th>
                    <th className="px-4 py-3 text-right">Still to pay</th>
                    <th className="px-4 py-3 text-center">Status</th>
                    <th className="px-4 py-3 text-center">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200">
                  {periods.map((p) => (
                    <tr key={p.id} className="hover:bg-zinc-50 transition">
                      <td className="px-6 py-4">
                        <span className="font-bold text-[#424143] text-base">
                          {monthNames[p.periodMonth - 1]} {p.periodYear}
                        </span>
                        <span className="block text-xs text-zinc-400">
                          {p.totalCalendarDays} Days ({p.workingDays} Working)
                        </span>
                      </td>
                      <td className="px-4 py-4 font-mono text-xs text-zinc-600">
                        {p.startDate} to {p.endDate}
                      </td>
                      <td className="px-4 py-4 text-right font-medium text-zinc-700">
                        {formatINR(p.grossTotal)}
                      </td>
                      <td className="px-4 py-4 text-right font-medium text-red-600">
                        {formatINR(p.deductionsTotal)}
                      </td>
                      <td className="px-4 py-4 text-right font-black text-purple-700">
                        {formatINR(p.netPayableTotal)}
                      </td>
                      <td className="px-4 py-4 text-right font-bold text-emerald-700">
                        {formatINR(p.paidTotal)}
                      </td>
                      <td className="px-4 py-4 text-right font-bold text-amber-700">
                        {formatINR(p.outstandingTotal)}
                      </td>
                      <td className="px-4 py-4 text-center">{getStatusBadge(p.status)}</td>
                      <td className="px-4 py-4 text-center">
                        <Link
                          href={`/payroll/${p.id}`}
                          className="inline-flex items-center gap-1 rounded border border-zinc-300 bg-white px-3 py-1 text-xs font-bold text-[#BC2229] hover:bg-zinc-50"
                        >
                          <span>Manage Run</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        )}
        {/* Create Period Modal */}
        {showCreateModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
            <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl">
              <h3 className="text-lg font-bold text-[#424143]">Create Monthly Pay Period</h3>
              <p className="mt-1 text-xs text-zinc-500">
                Initializes a draft period for attendance calculation and payroll preparation.
              </p>

              {errorMsg && (
                <div className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                  {errorMsg}
                </div>
              )}

              <form onSubmit={handleCreatePeriod} className="mt-4 space-y-4 text-xs">
                <div>
                  <label className="block font-bold text-zinc-700 mb-1">Select Month *</label>
                  <select
                    value={month}
                    onChange={(e) => setMonth(parseInt(e.target.value, 10))}
                    className="w-full rounded border border-zinc-300 p-2.5 text-sm bg-white"
                  >
                    {monthNames.map((name, idx) => (
                      <option key={idx + 1} value={idx + 1}>
                        {name} ({idx + 1})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-zinc-700 mb-1">Select Year *</label>
                  <input
                    type="number"
                    required
                    min={2024}
                    max={2035}
                    value={year}
                    onChange={(e) => setYear(parseInt(e.target.value, 10))}
                    className="w-full rounded border border-zinc-300 p-2 text-sm"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-4 border-t border-zinc-200">
                  <button
                    type="button"
                    onClick={() => setShowCreateModal(false)}
                    className="rounded border border-zinc-300 px-4 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="rounded bg-[#BC2229] px-4 py-2 text-xs font-bold text-white hover:bg-[#A71D23] transition disabled:opacity-50"
                  >
                    {submitting ? 'Creating...' : 'Initialize Period'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
