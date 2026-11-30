'use client';

import React, { useState, useEffect } from 'react';
import { AppShell } from '@/components/layout/AppShell';
import {
  Clock,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  FileEdit,
  ShieldCheck,
  Search,
  Filter,
} from 'lucide-react';

export default function AttendanceReviewPage() {
  const [records, setRecords] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'flagged' | 'all'>('flagged');
  const [actionModal, setActionModal] = useState<{
    record: any;
    decision: 'approved' | 'rejected';
  } | null>(null);
  const [reviewReason, setReviewReason] = useState('');
  const [processing, setProcessing] = useState(false);
  const [message, setMessage] = useState<{ type: string; text: string } | null>(null);

  const fetchRecords = async () => {
    setLoading(true);
    try {
      const url = activeTab === 'flagged' ? '/api/attendance/list?status=flagged' : '/api/attendance/list';
      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        setRecords(data.records || []);
      }
    } catch {
      // Ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRecords();
  }, [activeTab]);

  const handleReviewAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actionModal) return;

    if (actionModal.decision === 'rejected' && !reviewReason.trim()) {
      setMessage({ type: 'error', text: 'Mandatory reason required when rejecting an attendance entry.' });
      return;
    }

    setProcessing(true);
    try {
      const res = await fetch('/api/attendance/review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          attendanceId: actionModal.record.id,
          decision: actionModal.decision,
          reviewNotes: reviewReason || 'Supervisor verified attendance on shopfloor.',
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setMessage({ type: 'error', text: data.error || 'Failed to submit review.' });
      } else {
        setMessage({ type: 'success', text: `Attendance entry ${actionModal.decision} successfully.` });
        setActionModal(null);
        setReviewReason('');
        fetchRecords();
      }
    } catch {
      setMessage({ type: 'error', text: 'Network connection failed.' });
    } finally {
      setProcessing(false);
    }
  };

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <h1 className="text-2xl font-black text-[#424143] md:text-3xl">Attendance review</h1>
            <p className="mt-1 text-sm text-zinc-500">
              Audit flagged photo submissions, timestamp discrepancies and supervisor overrides
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setActiveTab('flagged')}
              className={`rounded-lg px-4 py-2 text-xs font-bold transition ${
                activeTab === 'flagged'
                  ? 'bg-[#BC2229] text-white shadow'
                  : 'bg-white text-zinc-600 border border-zinc-200 hover:bg-zinc-50'
              }`}
            >
              Flagged For Review
            </button>
            <button
              onClick={() => setActiveTab('all')}
              className={`rounded-lg px-4 py-2 text-xs font-bold transition ${
                activeTab === 'all'
                  ? 'bg-[#BC2229] text-white shadow'
                  : 'bg-white text-zinc-600 border border-zinc-200 hover:bg-zinc-50'
              }`}
            >
              All Records
            </button>
          </div>
        </div>

        {message && (
          <div
            className={`flex items-center gap-2 rounded-xl p-4 text-sm ${
              message.type === 'success'
                ? 'border border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border border-red-200 bg-red-50 text-red-800'
            }`}
          >
            {message.type === 'success' ? <CheckCircle2 className="h-5 w-5" /> : <AlertTriangle className="h-5 w-5" />}
            <span>{message.text}</span>
          </div>
        )}

        {/* Review Table */}
        <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-sm">
          <div className="border-b border-zinc-200 bg-[#2A2A2B] px-6 py-4 text-white">
            <h2 className="text-sm font-bold uppercase tracking-wider">
              {activeTab === 'flagged' ? 'Flagged Entries Awaiting Decision' : 'All Logged Submissions'}
            </h2>
          </div>

          {loading ? (
            <div className="flex h-48 items-center justify-center">
              <div className="h-8 w-8 animate-spin rounded-full border-4 border-[#BC2229] border-t-transparent" />
            </div>
          ) : records.length === 0 ? (
            <div className="p-12 text-center text-sm text-zinc-500">
              <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-500 mb-2" />
              <p className="font-semibold text-zinc-700">No flagged entries pending review.</p>
              <p className="text-xs text-zinc-400 mt-1">All attendance submissions are current and verified.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-zinc-200 bg-zinc-50 text-xs font-bold uppercase tracking-wider text-zinc-600">
                  <tr>
                    <th className="px-6 py-3">Employee</th>
                    <th className="px-4 py-3">Type / Date</th>
                    <th className="px-4 py-3">Server time (shown locally)</th>
                    <th className="px-4 py-3">Photo EXIF time</th>
                    <th className="px-4 py-3">Time comparison</th>
                    <th className="px-4 py-3">Review Reason</th>
                    <th className="px-4 py-3 text-center">Status</th>
                    <th className="px-4 py-3 text-center">Decision</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200">
                  {records.map(({ record, employee }: any) => {
                    const diffMins = record.timestampDifferenceSeconds !== null && record.timestampDifferenceSeconds !== undefined
                      ? Math.round(record.timestampDifferenceSeconds / 60)
                      : null;

                    return (
                      <tr key={record.id} className="hover:bg-zinc-50 transition">
                        <td className="px-6 py-4">
                          <p className="font-bold text-[#424143]">
                            {employee.firstName} {employee.lastName}
                          </p>
                          <span className="font-mono text-xs text-zinc-500">{employee.employeeCode}</span>
                          <span className="ml-2 text-xs text-zinc-400">• {employee.assignedSite}</span>
                        </td>
                        <td className="px-4 py-4">
                          <span className="font-bold uppercase text-[#BC2229]">{record.checkType}</span>
                          <span className="block text-xs text-zinc-500">{record.attendanceDate}</span>
                        </td>
                        <td className="px-4 py-4 font-mono text-xs text-zinc-700">
                          {new Date(record.serverReceivedAt).toLocaleTimeString()}
                        </td>
                        <td className="px-4 py-4 font-mono text-xs text-zinc-700">
                          {record.exifCaptureTime
                            ? new Date(record.exifCaptureTime).toLocaleTimeString()
                            : 'Not embedded'}
                        </td>
                        <td className="px-4 py-4">
                          {diffMins !== null ? (
                            <span
                              className={`font-mono text-xs font-bold ${
                                diffMins > 15 ? 'text-red-600' : 'text-emerald-700'
                              }`}
                            >
                              {diffMins} min diff
                            </span>
                          ) : (
                            <span className="text-xs text-zinc-600">Not available</span>
                          )}
                        </td>
                        <td className="px-4 py-4 text-xs text-zinc-600 max-w-xs">
                          {record.metadataStatus === 'missing' && ['approved', 'auto_approved'].includes(record.reviewStatus)
                            ? 'Photo has no embedded time, as is common with browser cameras. Server time is the official attendance time.'
                            : record.flagReason || (record.isCorrected ? `Corrected: ${record.correctionReason}` : 'No review issue recorded')}
                        </td>
                        <td className="px-4 py-4 text-center">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold ${
                              record.reviewStatus === 'approved' || record.reviewStatus === 'auto_approved'
                                ? 'bg-emerald-100 text-emerald-800'
                                : record.reviewStatus === 'flagged'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-red-100 text-red-800'
                            }`}
                          >
                            {record.reviewStatus}
                          </span>
                        </td>
                        <td className="px-4 py-4 text-center">
                          {record.reviewStatus === 'flagged' ? (
                            <div className="flex items-center justify-center gap-1.5">
                              <button
                                onClick={() => setActionModal({ record, decision: 'approved' })}
                                className="rounded bg-emerald-600 px-2.5 py-1 text-xs font-bold text-white hover:bg-emerald-700 transition"
                              >
                                Approve
                              </button>
                              <button
                                onClick={() => setActionModal({ record, decision: 'rejected' })}
                                className="rounded bg-red-600 px-2.5 py-1 text-xs font-bold text-white hover:bg-red-700 transition"
                              >
                                Reject
                              </button>
                            </div>
                          ) : (
                            <span className="text-xs text-zinc-400">Reviewed</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Modal for Decision */}
        {actionModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
            <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
              <h3 className="text-lg font-bold text-[#424143] capitalize">
                Confirm {actionModal.decision} Attendance
              </h3>
              <p className="mt-1 text-xs text-zinc-500">
                Action will be permanently recorded in the immutable audit log under your supervisor ID.
              </p>

              <form onSubmit={handleReviewAction} className="mt-4 space-y-4">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-zinc-600 mb-1">
                    Supervisor Reason / Shopfloor Verification Notes
                  </label>
                  <textarea
                    rows={3}
                    required={actionModal.decision === 'rejected'}
                    value={reviewReason}
                    onChange={(e) => setReviewReason(e.target.value)}
                    placeholder="e.g. Verified employee was physically present at welding bay 2; camera clock had drifted."
                    className="w-full rounded-lg border border-zinc-300 p-3 text-sm focus:border-[#BC2229] focus:outline-none"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setActionModal(null)}
                    className="rounded-lg border border-zinc-300 px-4 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={processing}
                    className={`rounded-lg px-4 py-2 text-xs font-bold text-white transition ${
                      actionModal.decision === 'approved' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-red-600 hover:bg-red-700'
                    }`}
                  >
                    {processing ? 'Recording...' : `Confirm ${actionModal.decision}`}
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
