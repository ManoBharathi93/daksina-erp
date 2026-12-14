'use client';

import React, { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import { AppShell } from '@/components/layout/AppShell';
import Link from 'next/link';
import { ProjectStaffPanel } from '@/components/projects/ProjectStaffPanel';
import {
  Briefcase,
  TrendingUp,
  Receipt,
  AlertTriangle,
  ArrowLeft,
  PlusCircle,
  FileEdit,
  Building,
  CheckCircle2,
  Clock,
  ShieldCheck,
  CreditCard,
  UserCheck,
} from 'lucide-react';

export default function ProjectDetailPage() {
  const params = useParams();
  const projectId = params.id as string;

  const [data, setData] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [currentUser, setCurrentUser] = useState<any | null>(null);
  const [managers, setManagers] = useState<Array<{ id: string; fullName: string; username: string }>>([]);
  const [managerId, setManagerId] = useState('');
  const [savingManager, setSavingManager] = useState(false);
  const [activeTab, setActiveTab] = useState<'expenses' | 'budget_revisions' | 'commitments' | 'labour'>('expenses');

  // Budget Revision Modal
  const [budgetModal, setBudgetModal] = useState(false);
  const [revisedBudget, setRevisedBudget] = useState('');
  const [revisionReason, setRevisionReason] = useState('');
  const [revisingBudget, setRevisingBudget] = useState(false);

  // Expense Modal
  const [expenseModal, setExpenseModal] = useState(false);
  const [expenseDate, setExpenseDate] = useState(new Date().toISOString().split('T')[0]);
  const [category, setCategory] = useState('raw_materials_steel');
  const [vendorName, setVendorName] = useState('');
  const [invoiceRef, setInvoiceRef] = useState('');
  const [expenseDesc, setExpenseDesc] = useState('');
  const [taxableAmount, setTaxableAmount] = useState('');
  const [taxAmount, setTaxAmount] = useState('0.00');
  const [recordingExpense, setRecordingExpense] = useState(false);
  const [progressModal, setProgressModal] = useState(false);
  const [progressPercent, setProgressPercent] = useState('0');
  const [progressSummary, setProgressSummary] = useState('');
  const [progressMilestone, setProgressMilestone] = useState('');
  const [projectStatus, setProjectStatus] = useState('in_progress');
  const [savingProgress, setSavingProgress] = useState(false);

  const [message, setMessage] = useState<{ type: string; text: string } | null>(null);

  const fetchProjectDetails = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/projects/${projectId}`);
      if (res.ok) {
        const json = await res.json();
        setData(json);
        setManagerId(json.projectManager?.id || '');
        if (json.project && !revisedBudget) {
          setRevisedBudget(json.project.approvedBudget);
        }
      }
    } catch {
      // Ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (projectId) {
      fetchProjectDetails();
    }
    fetch('/api/auth/me').then((res) => res.ok ? res.json() : null).then((json) => setCurrentUser(json?.user || null));
  }, [projectId]);
  useEffect(() => {
    if (currentUser?.role === 'owner_admin') fetch('/api/projects/managers').then(r => r.ok ? r.json() : null).then(data => setManagers(data?.managers || [])).catch(() => {});
  }, [currentUser?.role]);

  async function assignManager() {
    setSavingManager(true);
    try {
      const response = await fetch(`/api/projects/${projectId}/manager`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ managerId }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not assign manager.');
      setMessage({ type: 'success', text: 'Project manager assigned. Their project lists and task forms now use this assignment.' });
      await fetchProjectDetails();
    } catch (error) { setMessage({ type: 'error', text: error instanceof Error ? error.message : 'Could not assign manager.' }); }
    finally { setSavingManager(false); }
  }

  const handleProgressUpdate = async (event: React.FormEvent) => {
    event.preventDefault();
    setSavingProgress(true);
    try {
      const res = await fetch(`/api/projects/${projectId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          progressPercent,
          summary: progressSummary,
          milestone: progressMilestone,
          status: projectStatus,
          updateDate: new Date().toISOString().split('T')[0],
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to publish progress.');
      setProgressModal(false);
      setProgressSummary('');
      setProgressMilestone('');
      setMessage({ type: 'success', text: 'Project progress published to the customer portal.' });
      await fetchProjectDetails();
    } catch (error) {
      setMessage({ type: 'error', text: error instanceof Error ? error.message : 'Failed to publish progress.' });
    } finally {
      setSavingProgress(false);
    }
  };

  const handleReviseBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!revisedBudget || !revisionReason.trim()) {
      setMessage({ type: 'error', text: 'Revised budget amount and mandatory justification reason are required.' });
      return;
    }

    setRevisingBudget(true);
    try {
      const res = await fetch(`/api/projects/${projectId}/budget-revision`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ revisedBudget, revisionReason }),
      });

      const resJson = await res.json();
      if (!res.ok) {
        setMessage({ type: 'error', text: resJson.error || 'Failed to revise budget.' });
      } else {
        setMessage({ type: 'success', text: resJson.message || 'Budget revised successfully!' });
        setBudgetModal(false);
        setRevisionReason('');
        fetchProjectDetails();
      }
    } catch {
      setMessage({ type: 'error', text: 'Network connection failed.' });
    } finally {
      setRevisingBudget(false);
    }
  };

  const handleRecordExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!category.trim() || !expenseDesc || !taxableAmount) {
      setMessage({ type: 'error', text: 'Category, description, and taxable amount are required.' });
      return;
    }

    setRecordingExpense(true);
    try {
      const res = await fetch(`/api/projects/${projectId}/expense`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          expenseDate,
          category,
          vendorName,
          invoiceReference: invoiceRef,
          description: expenseDesc,
          taxableAmount,
          taxAmount,
          status: 'approved',
        }),
      });

      const resJson = await res.json();
      if (!res.ok) {
        setMessage({ type: 'error', text: resJson.error || 'Failed to record expense.' });
      } else {
        setMessage({ type: 'success', text: resJson.message || 'Expense recorded successfully!' });
        setExpenseModal(false);
        setVendorName('');
        setInvoiceRef('');
        setExpenseDesc('');
        setTaxableAmount('');
        setTaxAmount('0.00');
        fetchProjectDetails();
      }
    } catch {
      setMessage({ type: 'error', text: 'Network connection failed.' });
    } finally {
      setRecordingExpense(false);
    }
  };

  const formatINR = (val: string | number) => {
    const num = Number(val) || 0;
    return '₹' + num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };

  if (!loading && data?.clientView) {
    return (
      <AppShell>
        <div className="mx-auto max-w-5xl space-y-6">
          <Link href="/projects" className="inline-flex items-center gap-2 text-sm font-bold text-zinc-600"><ArrowLeft className="h-4 w-4" /> Back to My Projects</Link>
          <div className="rounded-2xl bg-[#2A2A2B] p-8 text-white shadow-lg">
            <span className="font-mono text-sm text-amber-300">{data.project.projectCode}</span>
            <h1 className="mt-2 text-3xl font-black">{data.project.name}</h1>
            <p className="mt-2 text-sm text-zinc-300">{data.project.description || 'Project delivery progress from Daksina Techno Fab.'}</p>
            <div className="mt-8">
              <div className="mb-2 flex justify-between text-sm font-bold"><span>Overall completion</span><span>{Number(data.project.progressPercent).toFixed(0)}%</span></div>
              <div className="h-4 overflow-hidden rounded-full bg-white/15"><div className="h-full rounded-full bg-emerald-400" style={{ width: `${Math.min(100, Number(data.project.progressPercent))}%` }} /></div>
            </div>
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            <div className="rounded-xl border bg-white p-5"><span className="text-xs font-bold uppercase text-zinc-500">Status</span><p className="mt-2 font-black capitalize">{data.project.status.replace('_', ' ')}</p></div>
            <div className="rounded-xl border bg-white p-5"><span className="text-xs font-bold uppercase text-zinc-500">Site</span><p className="mt-2 font-black">{data.project.siteLocation}</p></div>
            <div className="rounded-xl border bg-white p-5"><span className="text-xs font-bold uppercase text-zinc-500">Expected completion</span><p className="mt-2 font-black">{data.project.expectedCompletionDate}</p></div>
          </div>
          <div className="rounded-xl border bg-white p-6 shadow-sm">
            <h2 className="text-lg font-black text-[#424143]">Progress Updates</h2>
            <div className="mt-5 space-y-4">
              {data.progressUpdates?.length ? data.progressUpdates.map(({ update, author }: any) => <div key={update.id} className="border-l-4 border-emerald-500 pl-4">
                <div className="flex flex-wrap items-center justify-between gap-2"><span className="font-bold">{update.progressPercent}% complete {update.milestone ? `• ${update.milestone}` : ''}</span><span className="text-xs text-zinc-500">{update.updateDate}</span></div>
                <p className="mt-1 text-sm text-zinc-700">{update.summary}</p><p className="mt-1 text-xs text-zinc-400">Published by {author?.fullName || 'Project team'}</p>
              </div>) : <p className="text-sm text-zinc-500">No progress notes have been published yet.</p>}
            </div>
          </div>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Back Link */}
        <Link
          href="/projects"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-zinc-500 hover:text-[#BC2229] transition"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Projects Register</span>
        </Link>

        {loading ? (
          <div className="flex h-64 items-center justify-center">
            <div className="h-8 w-8 animate-spin rounded-full border-4 border-[#BC2229] border-t-transparent" />
          </div>
        ) : !data || !data.project ? (
          <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-[#BC2229]">
            Project not found.
          </div>
        ) : (
          <>
            {/* Project Header Card */}
            <div className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm md:p-8">
              <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-zinc-100 px-3 py-1 font-mono text-sm font-bold text-[#BC2229]">
                      {data.project.projectCode}
                    </span>
                    <span className="rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-bold text-blue-800 uppercase">
                      {data.project.status.replace('_', ' ')}
                    </span>
                  </div>
                  <h1 className="mt-3 text-2xl font-black text-[#424143] md:text-3xl">
                    {data.project.name}
                  </h1>
                  <p className="text-sm font-semibold text-zinc-600 mt-1">
                    Client: <span className="text-zinc-900">{data.customer?.businessName}</span> • Site: {data.project.siteLocation}
                  </p>
                  {currentUser?.role === 'owner_admin' && <div className="mt-3 flex flex-wrap items-center gap-2"><label htmlFor="project-manager" className="text-xs font-semibold">Project manager</label><select id="project-manager" value={managerId} onChange={e => setManagerId(e.target.value)} className="rounded-lg border border-zinc-300 bg-white p-2 text-sm"><option value="">Choose manager</option>{managers.map(manager => <option key={manager.id} value={manager.id}>{manager.fullName} ({manager.username})</option>)}</select><button type="button" disabled={!managerId || savingManager || managerId === data.projectManager?.id} onClick={assignManager} className="rounded-lg bg-[#BC2229] px-3 py-2 text-xs font-bold text-white disabled:opacity-50">{savingManager ? 'Saving…' : 'Assign'}</button></div>}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {(currentUser?.role === 'owner_admin' || currentUser?.role === 'project_manager') && <button
                    onClick={() => { setProgressPercent(data.project.progressPercent); setProjectStatus(data.project.status); setProgressModal(true); }}
                    className="rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-xs font-bold text-emerald-800"
                  >Update Progress</button>}
                  {currentUser?.role === 'owner_admin' && <button
                    onClick={() => setBudgetModal(true)}
                    className="rounded-xl border border-zinc-300 bg-white px-4 py-2.5 text-xs font-bold text-zinc-700 shadow-sm hover:bg-zinc-50 transition"
                  >
                    <span>Revise Budget</span>
                  </button>}

                  {['owner_admin', 'project_manager', 'accountant'].includes(currentUser?.role) && <button
                    onClick={() => setExpenseModal(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#BC2229] px-4 py-2.5 text-xs font-bold text-white shadow-md hover:bg-[#A71D23] transition"
                  >
                    <PlusCircle className="h-4 w-4" />
                    <span>Record Expense</span>
                  </button>}
                </div>
              </div>

              {message && (
                <div
                  className={`mt-4 flex items-center gap-2 rounded-xl p-3 text-xs font-medium ${
                    message.type === 'success'
                      ? 'border border-emerald-200 bg-emerald-50 text-emerald-800'
                      : 'border border-red-200 bg-red-50 text-red-800'
                  }`}
                >
                  {message.type === 'success' ? <CheckCircle2 className="h-4 w-4" /> : <AlertTriangle className="h-4 w-4" />}
                  <span>{message.text}</span>
                </div>
              )}
            </div>

            {currentUser?.role === 'owner_admin' && <ProjectStaffPanel projectId={projectId} />}

            <div className="rounded-xl border border-zinc-200 bg-white p-6 shadow-sm">
              <div className="flex items-center justify-between"><h2 className="font-black text-[#424143]">Delivery Progress</h2><span className="text-xl font-black text-emerald-700">{Number(data.project.progressPercent).toFixed(0)}%</span></div>
              <div className="mt-3 h-3 overflow-hidden rounded-full bg-zinc-200"><div className="h-full bg-emerald-600" style={{ width: `${Math.min(100, Number(data.project.progressPercent))}%` }} /></div>
              {data.progressUpdates?.length > 0 && <div className="mt-4 text-sm"><span className="font-bold">Latest update:</span> {data.progressUpdates[0].update.summary} <span className="text-zinc-400">({data.progressUpdates[0].update.updateDate})</span></div>}
            </div>

            {/* Financial Ledger Metric Cards Strip */}
            <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
              <div className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm">
                <span className="text-xs font-bold text-zinc-500 uppercase">Approved Budget (B)</span>
                <p className="mt-2 text-2xl font-black text-zinc-800">{formatINR(data.financials.approvedBudget)}</p>
                <span className="text-[11px] text-zinc-400">Revisions: {data.budgetRevisions?.length || 0} recorded</span>
              </div>

              <div className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm">
                <span className="text-xs font-bold text-zinc-500 uppercase">Actual Incurred (C)</span>
                <p className="mt-2 text-2xl font-black text-[#BC2229]">{formatINR(data.financials.actualIncurredCost)}</p>
                <span className="text-[11px] font-semibold text-emerald-700">
                  {data.financials.budgetUtilisationPercent}% of Approved Budget
                </span>
              </div>

              <div className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm">
                <span className="text-xs font-bold text-zinc-500 uppercase">Commitments (K)</span>
                <p className="mt-2 text-2xl font-black text-[#F89F35]">{formatINR(data.financials.approvedCommitments)}</p>
                <span className="text-[11px] text-zinc-400">Unincurred Purchase Orders</span>
              </div>

              <div className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm">
                <span className="text-xs font-bold text-zinc-500 uppercase">Budget Remaining</span>
                <p className={`mt-2 text-2xl font-black ${
                  Number(data.financials.budgetRemaining) < 0 ? 'text-red-600' : 'text-emerald-700'
                }`}>
                  {formatINR(data.financials.budgetRemaining)}
                </p>
                <span className="text-[11px] text-zinc-400">
                  After POs: {formatINR(data.financials.budgetRemainingAfterCommitments)}
                </span>
              </div>
            </div>

            {/* Profit & Margin Card */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <div className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm">
                <span className="text-xs font-bold text-zinc-500 uppercase">Invoiced Revenue (R)</span>
                <p className="mt-1 text-xl font-bold text-zinc-900">{formatINR(data.financials.invoicedRevenue)}</p>
                <p className="mt-1 text-xs text-zinc-400">
                  Collected: <strong className="text-emerald-700">{formatINR(data.financials.cashCollected)}</strong>
                </p>
              </div>

              <div className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm">
                <span className="text-xs font-bold text-zinc-500 uppercase">Project Profit (R - C)</span>
                {data.financials.isProfitCalculationComplete ? (
                  <>
                    <p className="mt-1 text-xl font-bold text-emerald-700">{formatINR(data.financials.actualProfit)}</p>
                    <p className="mt-1 text-xs text-zinc-400">
                      Actual Margin: <strong className="text-emerald-700">{data.financials.actualProfitMarginPercent}%</strong>
                    </p>
                  </>
                ) : (
                  <div className="mt-1">
                    <span className="text-sm font-bold text-amber-700">Incomplete Metric</span>
                    <p className="text-[11px] text-zinc-400">Unallocated labour excluded to prevent distorted profit</p>
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm">
                <span className="text-xs font-bold text-zinc-500 uppercase">Forecast Profit at Completion</span>
                <p className="mt-1 text-xl font-bold text-zinc-800">{formatINR(data.financials.forecastProfit)}</p>
                <p className="mt-1 text-xs text-zinc-400">
                  Forecast Margin: <strong className="text-zinc-700">{data.financials.forecastProfitMarginPercent}%</strong>
                </p>
              </div>
            </div>

            {/* Project Ledger Tabs */}
            <div className="rounded-xl border border-zinc-200 bg-white shadow-sm overflow-hidden">
              <div className="border-b border-zinc-200 bg-zinc-50 px-6 py-3 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setActiveTab('expenses')}
                    className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                      activeTab === 'expenses' ? 'bg-[#BC2229] text-white shadow' : 'text-zinc-600 hover:bg-zinc-200'
                    }`}
                  >
                    Expenses ({data.expenses?.length || 0})
                  </button>

                  <button
                    onClick={() => setActiveTab('budget_revisions')}
                    className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                      activeTab === 'budget_revisions' ? 'bg-[#BC2229] text-white shadow' : 'text-zinc-600 hover:bg-zinc-200'
                    }`}
                  >
                    Budget Revisions ({data.budgetRevisions?.length || 0})
                  </button>

                  <button
                    onClick={() => setActiveTab('commitments')}
                    className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                      activeTab === 'commitments' ? 'bg-[#BC2229] text-white shadow' : 'text-zinc-600 hover:bg-zinc-200'
                    }`}
                  >
                    Commitments (K) ({data.commitments?.length || 0})
                  </button>

                  <button
                    onClick={() => setActiveTab('labour')}
                    className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                      activeTab === 'labour' ? 'bg-[#BC2229] text-white shadow' : 'text-zinc-600 hover:bg-zinc-200'
                    }`}
                  >
                    Labour Allocations ({data.labourAllocations?.length || 0})
                  </button>
                </div>
              </div>

              {/* Tab 1: Expenses */}
              {activeTab === 'expenses' && (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-zinc-200 bg-zinc-50 text-xs font-bold uppercase tracking-wider text-zinc-600">
                      <tr>
                        <th className="px-6 py-3">Date</th>
                        <th className="px-4 py-3">Category</th>
                        <th className="px-4 py-3">Vendor</th>
                        <th className="px-4 py-3">Description</th>
                        <th className="px-4 py-3 text-right">Taxable</th>
                        <th className="px-4 py-3 text-right">GST Tax</th>
                        <th className="px-4 py-3 text-right">Total Amount</th>
                        <th className="px-4 py-3 text-center">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-200 text-xs">
                      {data.expenses?.map((e: any) => (
                        <tr key={e.id} className="hover:bg-zinc-50">
                          <td className="px-6 py-3 font-mono">{e.expenseDate}</td>
                          <td className="px-4 py-3 font-semibold text-zinc-700 capitalize">
                            {e.category.replace(/_/g, ' ')}
                          </td>
                          <td className="px-4 py-3 font-medium text-zinc-800">{e.vendorName}</td>
                          <td className="px-4 py-3 text-zinc-600 max-w-xs">{e.description}</td>
                          <td className="px-4 py-3 text-right font-mono">{formatINR(e.taxableAmount)}</td>
                          <td className="px-4 py-3 text-right font-mono text-zinc-500">{formatINR(e.taxAmount)}</td>
                          <td className="px-4 py-3 text-right font-mono font-bold text-[#BC2229]">{formatINR(e.totalAmount)}</td>
                          <td className="px-4 py-3 text-center">
                            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800 capitalize">
                              {e.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Tab 2: Budget Revisions */}
              {activeTab === 'budget_revisions' && (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-zinc-200 bg-zinc-50 text-xs font-bold uppercase tracking-wider text-zinc-600">
                      <tr>
                        <th className="px-6 py-3">Revision #</th>
                        <th className="px-4 py-3">Date</th>
                        <th className="px-4 py-3 text-right">Previous Budget</th>
                        <th className="px-4 py-3 text-right">Revised Budget</th>
                        <th className="px-4 py-3">Mandatory Justification Reason</th>
                        <th className="px-4 py-3">Approved By</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-200 text-xs">
                      {data.budgetRevisions?.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="px-6 py-8 text-center text-zinc-400">
                            No budget revisions recorded. Project is operating on initial approved baseline budget.
                          </td>
                        </tr>
                      ) : (
                        data.budgetRevisions?.map(({ revision: r, approver }: any) => (
                          <tr key={r.id} className="hover:bg-zinc-50">
                            <td className="px-6 py-3 font-bold text-[#BC2229]">Revision #{r.revisionNumber}</td>
                            <td className="px-4 py-3 font-mono">{new Date(r.approvedAt).toLocaleDateString()}</td>
                            <td className="px-4 py-3 text-right font-mono text-zinc-500">{formatINR(r.previousBudget)}</td>
                            <td className="px-4 py-3 text-right font-mono font-bold text-emerald-700">{formatINR(r.revisedBudget)}</td>
                            <td className="px-4 py-3 text-zinc-800 font-medium">{r.revisionReason}</td>
                            <td className="px-4 py-3 font-semibold text-zinc-700">{approver?.fullName || 'Authorized Officer'}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Tab 3: Commitments */}
              {activeTab === 'commitments' && (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-zinc-200 bg-zinc-50 text-xs font-bold uppercase tracking-wider text-zinc-600">
                      <tr>
                        <th className="px-6 py-3">PO Reference</th>
                        <th className="px-4 py-3">Date</th>
                        <th className="px-4 py-3">Vendor</th>
                        <th className="px-4 py-3">Description</th>
                        <th className="px-4 py-3 text-right">Committed Amount (K)</th>
                        <th className="px-4 py-3 text-center">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-200 text-xs">
                      {data.commitments?.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="px-6 py-8 text-center text-zinc-400">
                            No active commitments recorded.
                          </td>
                        </tr>
                      ) : (
                        data.commitments?.map((c: any) => (
                          <tr key={c.id} className="hover:bg-zinc-50">
                            <td className="px-6 py-3 font-mono font-bold text-zinc-800">{c.poReference}</td>
                            <td className="px-4 py-3 font-mono">{c.commitmentDate}</td>
                            <td className="px-4 py-3 font-medium">{c.vendorName}</td>
                            <td className="px-4 py-3 text-zinc-600">{c.description}</td>
                            <td className="px-4 py-3 text-right font-mono font-bold text-[#F89F35]">{formatINR(c.committedAmount)}</td>
                            <td className="px-4 py-3 text-center">
                              <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-bold text-amber-800 uppercase">
                                {c.status}
                              </span>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Tab 4: Labour Allocations */}
              {activeTab === 'labour' && (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-zinc-200 bg-zinc-50 text-xs font-bold uppercase tracking-wider text-zinc-600">
                      <tr>
                        <th className="px-6 py-3">Employee</th>
                        <th className="px-4 py-3">Date</th>
                        <th className="px-4 py-3 text-right">Hours Worked</th>
                        <th className="px-4 py-3 text-right">Hourly Rate</th>
                        <th className="px-4 py-3 text-right">Total Labour Cost</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-200 text-xs">
                      {data.labourAllocations?.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="px-6 py-8 text-center text-zinc-400">
                            No labour hours currently allocated.
                          </td>
                        </tr>
                      ) : (
                        data.labourAllocations?.map(({ allocation: l, employee: emp }: any) => (
                          <tr key={l.id} className="hover:bg-zinc-50">
                            <td className="px-6 py-3 font-medium text-zinc-800">
                              {emp.firstName} {emp.lastName} ({emp.employeeCode}) - {emp.designation}
                            </td>
                            <td className="px-4 py-3 font-mono">{l.allocationDate}</td>
                            <td className="px-4 py-3 text-right font-mono font-bold">{l.hoursWorked} hrs</td>
                            <td className="px-4 py-3 text-right font-mono">{formatINR(l.hourlyCostRate)}/hr</td>
                            <td className="px-4 py-3 text-right font-mono font-bold text-[#BC2229]">{formatINR(l.totalLabourCost)}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        )}

        {progressModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
            <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
              <h3 className="text-lg font-black text-[#424143]">Publish Project Progress</h3>
              <p className="mt-1 text-xs text-zinc-500">This update will be visible to the linked customer account.</p>
              <form onSubmit={handleProgressUpdate} className="mt-5 space-y-4 text-sm">
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="font-bold text-zinc-700">Completion % *<input required type="number" min="0" max="100" step="0.01" value={progressPercent} onChange={(e) => setProgressPercent(e.target.value)} className="mt-1 w-full rounded border p-2" /></label>
                  <label className="font-bold text-zinc-700">Project status<select value={projectStatus} onChange={(e) => setProjectStatus(e.target.value)} className="mt-1 w-full rounded border bg-white p-2"><option value="planning">Planning</option><option value="in_progress">In progress</option><option value="on_hold">On hold</option><option value="completed">Completed</option></select></label>
                </div>
                <label className="block font-bold text-zinc-700">Milestone (Optional)<input value={progressMilestone} onChange={(e) => setProgressMilestone(e.target.value)} placeholder="e.g. Main frame fabrication completed" className="mt-1 w-full rounded border p-2" /></label>
                <label className="block font-bold text-zinc-700">Customer-visible summary *<textarea required rows={4} value={progressSummary} onChange={(e) => setProgressSummary(e.target.value)} placeholder="Describe completed work, current activity, and next step." className="mt-1 w-full rounded border p-2" /></label>
                <div className="flex justify-end gap-2 border-t pt-4"><button type="button" onClick={() => setProgressModal(false)} className="rounded border px-4 py-2 font-semibold">Cancel</button><button disabled={savingProgress} className="rounded bg-emerald-700 px-4 py-2 font-bold text-white disabled:opacity-50">{savingProgress ? 'Publishing...' : 'Publish Update'}</button></div>
              </form>
            </div>
          </div>
        )}

        {/* Budget Revision Modal */}
        {budgetModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
            <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
              <h3 className="text-lg font-bold text-[#424143]">Approved Budget Revision</h3>
              <p className="mt-1 text-xs text-zinc-500">
                Statutory audit constraint: Historical budgets are permanently archived and never silently overwritten.
              </p>

              <form onSubmit={handleReviseBudget} className="mt-4 space-y-4 text-xs">
                <div>
                  <label className="block font-bold text-zinc-700 mb-1">New Approved Budget (INR) *</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={revisedBudget}
                    onChange={(e) => setRevisedBudget(e.target.value)}
                    className="w-full rounded border border-zinc-300 p-2 text-sm font-bold text-[#BC2229]"
                  />
                  <p className="mt-1 text-[11px] text-zinc-400">Current Budget: {formatINR(data.project.approvedBudget)}</p>
                </div>

                <div>
                  <label className="block font-bold text-zinc-700 mb-1">Mandatory Revision Justification Reason *</label>
                  <textarea
                    rows={3}
                    required
                    value={revisionReason}
                    onChange={(e) => setRevisionReason(e.target.value)}
                    placeholder="e.g. Scope variation approved by client letter Ref L&T/CRANE/VAR-02 for heavy duty box girders."
                    className="w-full rounded border border-zinc-300 p-2 text-sm"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-4 border-t border-zinc-200">
                  <button
                    type="button"
                    onClick={() => setBudgetModal(false)}
                    className="rounded border border-zinc-300 px-4 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={revisingBudget}
                    className="rounded bg-[#BC2229] px-4 py-2 text-xs font-bold text-white hover:bg-[#A71D23] transition disabled:opacity-50"
                  >
                    {revisingBudget ? 'Recording...' : 'Authorize Revision'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Record Expense Modal */}
        {expenseModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
            <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl overflow-y-auto max-h-[90vh]">
              <h3 className="text-lg font-bold text-[#424143]">Record Project Incurred Expense</h3>
              <p className="mt-0.5 text-xs text-zinc-500">
                Segregates taxable value and GST. Feeds project actual incurred cost C.
              </p>

              <form onSubmit={handleRecordExpense} className="mt-4 space-y-4 text-xs">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-zinc-700 mb-1">Expense Date *</label>
                    <input
                      type="date"
                      required
                      value={expenseDate}
                      onChange={(e) => setExpenseDate(e.target.value)}
                      className="w-full rounded border border-zinc-300 p-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-zinc-700 mb-1">Category *</label>
                    <input
                      type="text"
                      list="expense-category-suggestions"
                      required
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      placeholder="Material, site transport, food, fuel, or any category"
                      className="w-full rounded border border-zinc-300 p-2 text-sm bg-white"
                    />
                    <datalist id="expense-category-suggestions"><option value="Material cost" /><option value="Site transport cost" /><option value="Food" /><option value="Fuel" /><option value="Equipment rental" /><option value="Subcontractor" /></datalist>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-zinc-700 mb-1">Vendor / Supplier Name (Optional)</label>
                    <input
                      type="text"
                      value={vendorName}
                      onChange={(e) => setVendorName(e.target.value)}
                      placeholder="e.g. Steel Authority of India Ltd (SAIL)"
                      className="w-full rounded border border-zinc-300 p-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-zinc-700 mb-1">Invoice Reference #</label>
                    <input
                      type="text"
                      value={invoiceRef}
                      onChange={(e) => setInvoiceRef(e.target.value)}
                      placeholder="e.g. SAIL/INV/2026/8899"
                      className="w-full rounded border border-zinc-300 p-2 text-sm font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-zinc-700 mb-1">Description *</label>
                  <input
                    type="text"
                    required
                    value={expenseDesc}
                    onChange={(e) => setExpenseDesc(e.target.value)}
                    placeholder="e.g. 12 Tonnes of IS 2062 E250 Steel Plates"
                    className="w-full rounded border border-zinc-300 p-2 text-sm"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-zinc-700 mb-1">Taxable Amount (INR) *</label>
                    <input
                      type="number"
                      step="0.01"
                      required
                      value={taxableAmount}
                      onChange={(e) => setTaxableAmount(e.target.value)}
                      placeholder="e.g. 500000.00"
                      className="w-full rounded border border-zinc-300 p-2 text-sm font-bold text-zinc-800"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-zinc-700 mb-1">GST Tax Amount (INR)</label>
                    <input
                      type="number"
                      step="0.01"
                      value={taxAmount}
                      onChange={(e) => setTaxAmount(e.target.value)}
                      placeholder="e.g. 90000.00 (18% GST)"
                      className="w-full rounded border border-zinc-300 p-2 text-sm font-mono"
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-4 border-t border-zinc-200">
                  <button
                    type="button"
                    onClick={() => setExpenseModal(false)}
                    className="rounded border border-zinc-300 px-4 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={recordingExpense}
                    className="rounded bg-[#BC2229] px-4 py-2 text-xs font-bold text-white hover:bg-[#A71D23] transition disabled:opacity-50"
                  >
                    {recordingExpense ? 'Saving...' : 'Record Expense'}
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
