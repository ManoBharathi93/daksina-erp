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
  Eye,
  X,
} from 'lucide-react';

export default function AttendanceReviewPage() {
  const [records, setRecords] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [photoRecord, setPhotoRecord] = useState<{ id: string; employeeName: string; date: string; checkType: string } | null>(null);
  const [photoError, setPhotoError] = useState(false);
  const [activeTab, setActiveTab] = useState<'flagged' | 'all'>('flagged');
  const [actionModal, setActionModal] = useState<{
    record: any;
    decision: 'approved' | 'rejected';
  } | null>(null);
  const [reviewReason, setReviewReason] = useState('');
  const [processing, setProcessing] = useState(false);
  const [message, setMessage] = useState<{ type: string; text: string } | null>(null);

  const fetchRecords = async (nextPage = 0) => {
    if (nextPage === 0) setLoading(true);
    else setLoadingMore(true);
    try {
      const url = `/api/attendance/list?page=${nextPage}${activeTab === 'flagged' ? '&status=flagged' : ''}`;
      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        setRecords((current) => nextPage === 0 ? data.records || [] : [...current, ...(data.records || [])]);
        setPage(nextPage);
        setHasMore(Boolean(data.hasMore));
      }
    } catch {
      // Ignore
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  };

  useEffect(() => {
    void fetchRecords();
  }, [activeTab]);

  useEffect(() => {
    fetch('/api/auth/me').then((res) => res.ok ? res.json() : null)
      .then((data) => setIsAdmin(Boolean(data?.user?.access?.attendance?.read)))
      .catch(() => setIsAdmin(false));
  }, []);

  useEffect(() => {
    if (!photoRecord) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setPhotoRecord(null);
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [photoRecord]);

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
        void fetchRecords();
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
              <p className="font-semibold text-zinc-700">{activeTab === 'flagged' ? 'No flagged entries pending review.' : 'No attendance entries found.'}</p>
              <p className="text-xs text-zinc-400 mt-1">{activeTab === 'flagged' ? 'There are no entries waiting for a decision.' : 'New attendance submissions will appear here.'}</p>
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
                    {isAdmin && <th className="px-4 py-3 text-center">Photo</th>}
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
                        {isAdmin && (
                          <td className="px-4 py-4 text-center">
                            <button
                              type="button"
                              onClick={() => {
                                setPhotoError(false);
                                setPhotoRecord({ id: record.id, employeeName: `${employee.firstName} ${employee.lastName}`, date: record.attendanceDate, checkType: record.checkType });
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-zinc-300 px-2.5 py-1.5 text-xs font-semibold text-zinc-800 hover:border-[#BC2229] hover:text-[#BC2229]"
                              aria-label={`View ${employee.firstName} ${employee.lastName}'s ${record.checkType === 'in' ? 'check-in' : 'check-out'} photo from ${record.attendanceDate}`}
                            >
                              <Eye className="h-3.5 w-3.5" /> View
                            </button>
                          </td>
                        )}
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
          {!loading && hasMore && (
            <div className="border-t border-zinc-200 p-4 text-center">
              <button type="button" disabled={loadingMore} onClick={() => void fetchRecords(page + 1)} className="rounded-lg border border-zinc-300 px-4 py-2 text-sm font-semibold text-zinc-800 hover:bg-zinc-50 disabled:opacity-50">
                {loadingMore ? 'Loading…' : 'Load older entries'}
              </button>
            </div>
          )}
        </div>

        {photoRecord && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4" role="dialog" aria-modal="true" aria-label={`Attendance photo for ${photoRecord.employeeName}`} onMouseDown={(event) => { if (event.target === event.currentTarget) setPhotoRecord(null); }}>
            <div className="w-full max-w-3xl rounded-2xl bg-white p-4 shadow-2xl sm:p-5">
              <div className="mb-3 flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-bold text-zinc-900">{photoRecord.employeeName}</h3>
                  <p className="text-xs text-zinc-600">{photoRecord.date} · {photoRecord.checkType === 'in' ? 'Check-in' : 'Check-out'} photograph</p>
                </div>
                <button type="button" onClick={() => setPhotoRecord(null)} className="rounded-lg p-2 text-zinc-600 hover:bg-zinc-100" aria-label="Close attendance photo"><X className="h-5 w-5" /></button>
              </div>
              {photoError ? (
                <p role="alert" className="rounded-lg bg-amber-50 p-6 text-center text-sm text-amber-900">The stored photograph could not be loaded. Please try again or ask the administrator to check storage.</p>
              ) : (
                <img src={`/api/attendance/${photoRecord.id}/photo`} alt={`${photoRecord.employeeName} ${photoRecord.checkType === 'in' ? 'check-in' : 'check-out'} attendance`} onError={() => setPhotoError(true)} className="mx-auto max-h-[75vh] w-auto max-w-full rounded-lg object-contain" />
              )}
            </div>
          </div>
        )}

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
