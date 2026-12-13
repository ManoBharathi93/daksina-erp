'use client';

import React, { useState, useEffect } from 'react';
import { AppShell } from '@/components/layout/AppShell';
import {
  CalendarCheck,
  CalendarPlus,
  Clock,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Calendar,
  User,
  ArrowRight,
} from 'lucide-react';

export default function LeaveManagementPage() {
  const [requests, setRequests] = useState<any[]>([]);
  const [leaveTypes, setLeaveTypes] = useState<any[]>([]);
  const [allocations, setAllocations] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [applyModal, setApplyModal] = useState(false);

  // New leave request form state
  const [leaveTypeId, setLeaveTypeId] = useState('');
  const [customType, setCustomType] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [isHalfDay, setIsHalfDay] = useState(false);
  const [halfDaySession, setHalfDaySession] = useState('first_half');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<{ type: string; text: string } | null>(null);

  // Rejection modal
  const [rejectModal, setRejectModal] = useState<{ id: string } | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');

  const fetchLeaveData = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/leaves');
      if (res.ok) {
        const data = await res.json();
        setRequests(data.requests || []);
        setLeaveTypes(data.leaveTypes || []);
        setAllocations(data.allocations || []);
        if (data.leaveTypes && data.leaveTypes.length > 0 && !leaveTypeId) {
          setLeaveTypeId(data.leaveTypes[0].id);
        }
      }
    } catch {
      // Ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLeaveData();
  }, []);

  const handleApplyLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setMessage(null);

    try {
      const res = await fetch('/api/leaves', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          leaveTypeId,
          customType,
          startDate,
          endDate: isHalfDay ? startDate : endDate,
          isHalfDay,
          halfDaySession: isHalfDay ? halfDaySession : undefined,
          reason,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setMessage({ type: 'error', text: data.error || 'Failed to submit leave request.' });
      } else {
        setMessage({ type: 'success', text: 'Leave request submitted for supervisor approval.' });
        setApplyModal(false);
        setStartDate('');
        setEndDate('');
        setReason('');
        setCustomType('');
        setIsHalfDay(false);
        fetchLeaveData();
      }
    } catch {
      setMessage({ type: 'error', text: 'Network connection failed.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleAction = async (requestId: string, action: 'approved' | 'rejected', notes?: string) => {
    try {
      const res = await fetch(`/api/leaves/${requestId}/action`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, reason: notes }),
      });

      const data = await res.json();
      if (!res.ok) {
        setMessage({ type: 'error', text: data.error || 'Action failed.' });
      } else {
        setMessage({ type: 'success', text: `Leave request ${action} successfully.` });
        setRejectModal(null);
        setRejectionReason('');
        fetchLeaveData();
      }
    } catch {
      setMessage({ type: 'error', text: 'Network error processing decision.' });
    }
  };

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <h1 className="text-2xl font-black text-[#424143] md:text-3xl">Leave requests</h1>
            <p className="mt-1 text-sm text-zinc-500">
              Request time off, check balances and follow approval status.
            </p>
          </div>

          <button
            onClick={() => setApplyModal(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-[#BC2229] px-4 py-2.5 text-sm font-bold text-white shadow-md hover:bg-[#A71D23] transition"
          >
            <CalendarPlus className="h-4 w-4" />
            <span>Apply For Leave</span>
          </button>
        </div>

        {message && (
          <div
            className={`flex items-center gap-2 rounded-xl p-4 text-sm font-medium ${
              message.type === 'success'
                ? 'border border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border border-red-200 bg-red-50 text-red-800'
            }`}
          >
            {message.type === 'success' ? <CheckCircle2 className="h-5 w-5" /> : <AlertCircle className="h-5 w-5" />}
            <span>{message.text}</span>
          </div>
        )}

        {/* My Leave Entitlement Balances */}
        {allocations.length > 0 && (
          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-500 mb-3">
              My Annual Leave Balances ({new Date().getFullYear()})
            </h2>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {allocations.map((a: any) => (
                <div key={a.allocation.id} className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm">
                  <span className="font-bold text-zinc-500 text-xs block">{a.leaveType.name}</span>
                  <p className="mt-1 text-2xl font-black text-[#BC2229]">
                    {Number(a.allocation.balanceDays).toFixed(1)} <span className="text-xs font-normal text-zinc-400">days left</span>
                  </p>
                  <div className="mt-2 text-[11px] text-zinc-400">
                    Allocated: {a.allocation.allocatedDays} • Used: {a.allocation.usedDays}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Leave Requests Table */}
        <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-sm">
          <div className="border-b border-zinc-200 bg-[#2A2A2B] px-6 py-4 text-white flex items-center justify-between">
            <h2 className="text-sm font-bold uppercase tracking-wider">Leave Applications & Decision History</h2>
            <span className="text-xs text-zinc-400">{requests.length} Requests Total</span>
          </div>

          {loading ? (
            <div className="flex h-48 items-center justify-center">
              <div className="h-8 w-8 animate-spin rounded-full border-4 border-[#BC2229] border-t-transparent" />
            </div>
          ) : requests.length === 0 ? (
            <div className="p-12 text-center text-sm text-zinc-500">
              No leave applications recorded in this period.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-zinc-200 bg-zinc-50 text-xs font-bold uppercase tracking-wider text-zinc-600">
                  <tr>
                    <th className="px-6 py-3">Employee</th>
                    <th className="px-4 py-3">Leave Type</th>
                    <th className="px-4 py-3">Duration</th>
                    <th className="px-4 py-3">Days</th>
                    <th className="px-4 py-3">Reason</th>
                    <th className="px-4 py-3 text-center">Status</th>
                    <th className="px-4 py-3 text-center">Supervisor Decision</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200">
                  {requests.map(({ request: r, leaveType, employee }: any) => (
                    <tr key={r.id} className="hover:bg-zinc-50 transition">
                      <td className="px-6 py-4">
                        <span className="font-bold text-[#424143]">
                          {employee.firstName} {employee.lastName}
                        </span>
                        <span className="font-mono text-xs text-zinc-500 block">{employee.employeeCode}</span>
                      </td>
                      <td className="px-4 py-4">
                        <span className="font-semibold text-zinc-700">{r.customType || leaveType.name}</span>
                        <span className="block text-[11px] text-zinc-400">{leaveType.isPaid ? 'Paid Leave' : 'Unpaid (LOP)'}</span>
                      </td>
                      <td className="px-4 py-4 font-mono text-xs text-zinc-600">
                        {r.startDate} {r.startDate !== r.endDate && `to ${r.endDate}`}
                        {r.isHalfDay && <span className="block text-[#F89F35] font-sans font-bold">Half-Day ({r.halfDaySession})</span>}
                      </td>
                      <td className="px-4 py-4 font-bold text-zinc-800">{Number(r.totalDays).toFixed(1)}</td>
                      <td className="px-4 py-4 text-xs text-zinc-600 max-w-xs">{r.reason}</td>
                      <td className="px-4 py-4 text-center">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold capitalize ${
                            r.status === 'approved'
                              ? 'bg-emerald-100 text-emerald-800'
                              : r.status === 'rejected'
                              ? 'bg-red-100 text-red-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {r.status}
                        </span>
                      </td>
                      <td className="px-4 py-4 text-center">
                        {r.status === 'pending' ? (
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              onClick={() => handleAction(r.id, 'approved', 'Approved by supervisor.')}
                              className="rounded bg-emerald-600 px-2.5 py-1 text-xs font-bold text-white hover:bg-emerald-700 transition"
                            >
                              Approve
                            </button>
                            <button
                              onClick={() => setRejectModal({ id: r.id })}
                              className="rounded bg-red-600 px-2.5 py-1 text-xs font-bold text-white hover:bg-red-700 transition"
                            >
                              Reject
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs text-zinc-400 font-medium">Decided</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Apply Modal */}
        {applyModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
            <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
              <h3 className="text-lg font-bold text-[#424143]">Submit Leave Request</h3>
              <p className="mt-1 text-xs text-zinc-500">
                System validates calendar overlaps and deducts from approved entitlements upon approval.
              </p>

              <form onSubmit={handleApplyLeave} className="mt-4 space-y-4 text-xs">
                <div>
                  <label className="block font-bold text-zinc-700 mb-1">Leave Type *</label>
                  <select
                    value={leaveTypeId}
                    onChange={(e) => setLeaveTypeId(e.target.value)}
                    className="w-full rounded border border-zinc-300 p-2 text-sm bg-white"
                  >
                    {leaveTypes.map((lt) => (
                      <option key={lt.id} value={lt.id}>
                        {lt.name} ({lt.code}) - {lt.isPaid ? 'Paid' : 'Unpaid'}
                      </option>
                    ))}
                  </select>
                  {leaveTypes.find(lt => lt.id === leaveTypeId)?.code === 'CUSTOM' && <input required minLength={2} maxLength={100} value={customType} onChange={e => setCustomType(e.target.value)} placeholder="Enter leave type" className="mt-2 w-full rounded border border-zinc-300 p-2 text-sm" />}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-zinc-700 mb-1">Start Date *</label>
                    <input
                      type="date"
                      required
                      value={startDate}
                      onChange={(e) => {
                        setStartDate(e.target.value);
                        if (!endDate || isHalfDay) setEndDate(e.target.value);
                      }}
                      className="w-full rounded border border-zinc-300 p-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-zinc-700 mb-1">End Date *</label>
                    <input
                      type="date"
                      required
                      disabled={isHalfDay}
                      value={isHalfDay ? startDate : endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className="w-full rounded border border-zinc-300 p-2 text-sm disabled:bg-zinc-100"
                    />
                  </div>
                </div>

                <div className="flex items-center gap-3 pt-1">
                  <input
                    type="checkbox"
                    id="halfDayToggle"
                    checked={isHalfDay}
                    onChange={(e) => {
                      setIsHalfDay(e.target.checked);
                      if (e.target.checked) setEndDate(startDate);
                    }}
                    className="h-4 w-4 rounded border-zinc-300 text-[#BC2229]"
                  />
                  <label htmlFor="halfDayToggle" className="text-zinc-700 font-semibold">
                    Half-Day Request
                  </label>
                  {isHalfDay && (
                    <select
                      value={halfDaySession}
                      onChange={(e) => setHalfDaySession(e.target.value)}
                      className="rounded border border-zinc-300 p-1 text-xs bg-white"
                    >
                      <option value="first_half">First Half (Morning)</option>
                      <option value="second_half">Second Half (Afternoon)</option>
                    </select>
                  )}
                </div>

                <div>
                  <label className="block font-bold text-zinc-700 mb-1">Reason for Leave *</label>
                  <textarea
                    rows={3}
                    required
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="Specify legitimate personal, health or urgent reason..."
                    className="w-full rounded border border-zinc-300 p-2 text-sm"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-4 border-t border-zinc-200">
                  <button
                    type="button"
                    onClick={() => setApplyModal(false)}
                    className="rounded border border-zinc-300 px-4 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="rounded bg-[#BC2229] px-4 py-2 text-xs font-bold text-white hover:bg-[#A71D23] transition disabled:opacity-50"
                  >
                    {submitting ? 'Validating...' : 'Submit Request'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Rejection Modal */}
        {rejectModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
            <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl">
              <h3 className="text-base font-bold text-red-700">Reject Leave Application</h3>
              <p className="mt-1 text-xs text-zinc-500">
                A mandatory justification must be recorded for audit and employee notification.
              </p>

              <div className="mt-4 space-y-3">
                <textarea
                  rows={3}
                  required
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  placeholder="e.g. Critical fabrication deadline for BHEL Kiln assembly on selected dates."
                  className="w-full rounded border border-zinc-300 p-2.5 text-xs"
                />

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setRejectModal(null)}
                    className="rounded border border-zinc-300 px-3 py-1.5 text-xs font-semibold text-zinc-700"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAction(rejectModal.id, 'rejected', rejectionReason)}
                    disabled={!rejectionReason.trim()}
                    className="rounded bg-red-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-red-700 disabled:opacity-50"
                  >
                    Confirm Rejection
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
