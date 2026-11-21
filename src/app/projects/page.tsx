'use client';

import React, { useState, useEffect } from 'react';
import { AppShell } from '@/components/layout/AppShell';
import Link from 'next/link';
import { WorkflowSteps } from '@/components/workspace/WorkspaceUI';
import {
  Briefcase,
  PlusCircle,
  Search,
  Building,
  Calendar,
  AlertTriangle,
  ArrowRight,
  TrendingUp,
  MapPin,
  Clock,
} from 'lucide-react';

export default function ProjectsPage() {
  const [projects, setProjects] = useState<any[]>([]);
  const [customers, setCustomers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [siteFilter, setSiteFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [showAddModal, setShowAddModal] = useState(false);

  const [newProject, setNewProject] = useState({
    name: '',
    customerId: '',
    description: '',
    siteLocation: '',
    startDate: new Date().toISOString().split('T')[0],
    expectedCompletionDate: new Date(Date.now() + 180 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    approvedBudget: '',
    contractValue: '',
  });
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [currentUser, setCurrentUser] = useState<any>(null);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [projRes, custRes, meRes] = await Promise.all([
        fetch('/api/projects'),
        fetch('/api/customers'),
        fetch('/api/auth/me'),
      ]);

      if (projRes.ok) {
        const data = await projRes.json();
        setProjects(data.projects || []);
      }
      if (custRes.ok) {
        const cData = await custRes.json();
        setCustomers(cData.customers || []);
        if (cData.customers && cData.customers.length > 0 && !newProject.customerId) {
          setNewProject((prev) => ({ ...prev, customerId: cData.customers[0].id }));
        }
      }
      if (meRes.ok) {
        const meData = await meRes.json();
        if (meData?.user) setCurrentUser(meData.user);
      }
    } catch {
      setErrorMsg('Could not load projects. Please refresh and try again.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg(null);

    try {
      const res = await fetch('/api/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newProject),
      });

      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Failed to create project.');
      } else {
        setShowAddModal(false);
        fetchData();
      }
    } catch {
      setErrorMsg('Network error.');
    } finally {
      setSaving(false);
    }
  };

  const formatINR = (val: string | number) => {
    const num = Number(val) || 0;
    return '₹' + num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };

  const filtered = projects.filter(
    (p) =>
      p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      p.projectCode.toLowerCase().includes(searchTerm.toLowerCase()) ||
      p.customer?.businessName?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const visibleProjects = filtered.filter(p => (!siteFilter || p.siteLocation === siteFilter) && (!statusFilter || p.status === statusFilter));
  return (
    <AppShell>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <h1 className="text-2xl font-black text-[#424143] md:text-3xl">
              {currentUser?.role === 'customer_client'
                ? 'Your projects'
                : 'Projects'}
            </h1>
            <p className="mt-1 text-sm text-zinc-500">
              {currentUser?.role === 'customer_client'
                ? 'Project status, fabrication progress, milestones, and delivery tracking'
                : 'Track progress, record daily expenses and keep each project within budget.'}
            </p>
          </div>

          {['owner_admin', 'project_manager'].includes(currentUser?.role) && (
            <button
              onClick={() => setShowAddModal(true)}
              className="inline-flex items-center gap-2 rounded-xl bg-[#BC2229] px-4 py-2.5 text-sm font-bold text-white shadow-md hover:bg-[#A71D23] transition"
            >
              <PlusCircle className="h-4 w-4" />
              <span>Add project</span>
            </button>
          )}
        </div>

        {currentUser?.role !== 'customer_client' && <WorkflowSteps steps={['Set up customer & project', 'Update progress & costs', 'Review budget & payments']} />}
        {errorMsg && !showAddModal && <p role="alert" className="rounded-lg bg-red-50 p-4 text-sm text-red-700">{errorMsg}</p>}
        <div className="flex flex-wrap items-center gap-3"><select aria-label="Project site" value={siteFilter} onChange={e => setSiteFilter(e.target.value)} className="max-w-full rounded-lg border bg-white px-3 py-2 text-sm"><option value="">All sites</option>{[...new Set(projects.map(p => p.siteLocation))].map(site => <option key={site}>{site}</option>)}</select><select aria-label="Project status" value={statusFilter} onChange={e => setStatusFilter(e.target.value)} className="rounded-lg border bg-white px-3 py-2 text-sm"><option value="">All statuses</option>{['planning', 'in_progress', 'on_hold', 'completed', 'cancelled'].map(s => <option key={s} value={s}>{s.replaceAll('_', ' ')}</option>)}</select><span className="text-xs text-zinc-500">{visibleProjects.length} projects</span></div>
        {/* Search */}
        <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-zinc-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search by Project Code, Name, or Customer..."
              className="w-full rounded-lg border border-zinc-300 py-2 pl-10 pr-4 text-sm focus:border-[#BC2229] focus:outline-none"
            />
          </div>
        </div>

        {/* Project Cards Grid */}
        {loading ? (
          <div className="flex h-64 items-center justify-center">
            <div className="h-8 w-8 animate-spin rounded-full border-4 border-[#BC2229] border-t-transparent" />
          </div>
        ) : visibleProjects.length === 0 ? (
          <div className="rounded-xl border border-zinc-200 bg-white p-12 text-center text-sm text-zinc-500">
            {projects.length ? 'No projects match these filters.' : currentUser?.role === 'customer_client' ? 'No project is linked to your customer account yet. Contact your Daksina project manager.' : <>No projects have been created yet. <Link href="/customers" className="font-semibold text-red-700 underline">Add a customer</Link>, then select <strong>Add project</strong> here.</>}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {visibleProjects.map((proj) => {
              const fin = proj.financials;
              const isOver = fin?.isOverBudget;

              return (
                <div
                  key={proj.id}
                  className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm hover:shadow-md transition flex flex-col justify-between"
                >
                  <div className="p-6">
                    <div className="flex items-start justify-between">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="rounded bg-zinc-100 px-2.5 py-0.5 text-xs font-mono font-bold text-[#BC2229]">
                            {proj.projectCode}
                          </span>
                          <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[11px] font-bold text-blue-800 uppercase">
                            {proj.status.replace('_', ' ')}
                          </span>
                        </div>
                        <h3 className="mt-2 text-lg font-bold text-[#424143] leading-snug">
                          {proj.name}
                        </h3>
                        <p className="text-xs font-semibold text-zinc-500 mt-0.5">
                          Client: <span className="text-zinc-800">{proj.customer?.businessName}</span>
                        </p>
                      </div>

                      <div className="text-right">
                        <span className="text-[11px] font-bold uppercase text-zinc-400 block">Progress</span>
                        <span className="text-sm font-black text-emerald-700">{proj.progressPercent}%</span>
                      </div>
                    </div>

                    <div className="mt-4 flex items-center gap-4 text-xs text-zinc-500 border-t border-zinc-100 pt-3">
                      <span className="flex items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5 text-zinc-400" />
                        <span>{proj.siteLocation}</span>
                      </span>
                      <span>•</span>
                      <span>{proj.startDate} to {proj.expectedCompletionDate}</span>
                    </div>

                    {/* Financial Metrics Strip */}
                    {currentUser?.role === 'customer_client' ? (
                      <div className="mt-5 grid grid-cols-2 gap-3 rounded-xl bg-indigo-50/60 p-3.5 text-xs border border-indigo-100">
                        <div>
                          <span className="text-[11px] text-indigo-900 block font-bold uppercase">Fabrication Stage</span>
                          <span className="font-extrabold text-emerald-700 text-sm">{proj.progressPercent}% Done</span>
                        </div>
                        <div>
                          <span className="text-[11px] text-indigo-900 block font-bold uppercase">Target Handover</span>
                          <span className="font-extrabold text-zinc-800 text-sm">{proj.expectedCompletionDate}</span>
                        </div>
                      </div>
                    ) : (
                      <div className="mt-5 grid grid-cols-3 gap-3 rounded-xl bg-zinc-50 p-3.5 text-xs">
                        <div>
                          <span className="text-[11px] text-zinc-400 block font-bold uppercase">Approved Budget</span>
                          <span className="font-extrabold text-zinc-800 text-sm">{formatINR(proj.approvedBudget)}</span>
                        </div>
                        <div>
                          <span className="text-[11px] text-zinc-400 block font-bold uppercase">Incurred Cost</span>
                          <span className="font-extrabold text-[#BC2229] text-sm">{formatINR(fin?.actualIncurredCost || 0)}</span>
                          <span className="block text-[10px] text-zinc-500">{fin?.budgetUtilisationPercent || 0}% Utilised</span>
                        </div>
                        <div>
                          <span className="text-[11px] text-zinc-400 block font-bold uppercase">Budget Remaining</span>
                          <span className={`font-extrabold text-sm ${isOver ? 'text-red-600' : 'text-emerald-700'}`}>
                            {formatINR(fin?.budgetRemaining || 0)}
                          </span>
                        </div>
                      </div>
                    )}

                    {currentUser?.role !== 'customer_client' && fin?.hasUnallocatedLabour && (
                      <div className="mt-3 flex items-center gap-1.5 rounded-lg bg-amber-50 px-3 py-1.5 text-xs text-amber-800 border border-amber-200">
                        <AlertTriangle className="h-3.5 w-3.5 text-amber-600 shrink-0" />
                        <span>Labour cost not fully allocated • Profit metrics labeled incomplete</span>
                      </div>
                    )}
                  </div>

                  <div className="border-t border-zinc-100 bg-zinc-50 px-6 py-3.5 flex items-center justify-between text-xs">
                    <span className="font-medium text-zinc-600">{currentUser?.role === 'customer_client' ? 'Customer progress view' : <>Contract Value: <strong className="text-zinc-900">{formatINR(proj.contractValue)}</strong></>}</span>
                    <Link
                      href={`/projects/${proj.id}`}
                      className="inline-flex items-center gap-1.5 font-bold text-[#BC2229] hover:text-[#A71D23] transition"
                    >
                      <span>{currentUser?.role === 'customer_client' ? 'View Progress' : 'Drill-down & Ledger'}</span>
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Create Project Modal */}
        {showAddModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
            <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl overflow-y-auto max-h-[90vh]">
              <h3 className="text-lg font-bold text-[#424143]">Create Industrial Project</h3>
              <p className="mt-0.5 text-xs text-zinc-500">
                Initializes project contract value, baseline approved budget B, and site tracking.
              </p>

              {errorMsg && (
                <div className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                  {errorMsg}
                </div>
              )}

              <form onSubmit={handleCreateProject} className="mt-4 space-y-4 text-xs">
                <div>
                  <label className="block font-bold text-zinc-700 mb-1">Project Name *</label>
                  <input
                    type="text"
                    required
                    value={newProject.name}
                    onChange={(e) => setNewProject({ ...newProject, name: e.target.value })}
                    placeholder="e.g. 60T Overhead Crane Girder Fabrication"
                    className="w-full rounded border border-zinc-300 p-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block font-bold text-zinc-700 mb-1">Associated Client / Customer *</label>
                  <select
                    value={newProject.customerId}
                    onChange={(e) => setNewProject({ ...newProject, customerId: e.target.value })}
                    className="w-full rounded border border-zinc-300 p-2 text-sm bg-white"
                  >
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.businessName} ({c.customerCode})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-zinc-700 mb-1">Site / Yard Location *</label>
                  <input
                    type="text"
                    required
                    value={newProject.siteLocation}
                    onChange={(e) => setNewProject({ ...newProject, siteLocation: e.target.value })}
                    className="w-full rounded border border-zinc-300 p-2 text-sm"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-zinc-700 mb-1">Start Date *</label>
                    <input
                      type="date"
                      required
                      value={newProject.startDate}
                      onChange={(e) => setNewProject({ ...newProject, startDate: e.target.value })}
                      className="w-full rounded border border-zinc-300 p-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-zinc-700 mb-1">Expected Completion *</label>
                    <input
                      type="date"
                      required
                      value={newProject.expectedCompletionDate}
                      onChange={(e) => setNewProject({ ...newProject, expectedCompletionDate: e.target.value })}
                      className="w-full rounded border border-zinc-300 p-2 text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-zinc-700 mb-1">Approved Budget (INR) *</label>
                    <input
                      type="number"
                      step="0.01"
                      required
                      value={newProject.approvedBudget}
                      onChange={(e) => setNewProject({ ...newProject, approvedBudget: e.target.value })}
                      className="w-full rounded border border-zinc-300 p-2 text-sm font-bold text-[#BC2229]"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-zinc-700 mb-1">Contract Value (INR) *</label>
                    <input
                      type="number"
                      step="0.01"
                      required
                      value={newProject.contractValue}
                      onChange={(e) => setNewProject({ ...newProject, contractValue: e.target.value })}
                      className="w-full rounded border border-zinc-300 p-2 text-sm font-bold text-zinc-800"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-zinc-700 mb-1">Scope / Technical Description</label>
                  <textarea
                    rows={2}
                    value={newProject.description}
                    onChange={(e) => setNewProject({ ...newProject, description: e.target.value })}
                    placeholder="Welding specifications, NDT testing standards..."
                    className="w-full rounded border border-zinc-300 p-2 text-sm"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-4 border-t border-zinc-200">
                  <button
                    type="button"
                    onClick={() => setShowAddModal(false)}
                    className="rounded border border-zinc-300 px-4 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="rounded bg-[#BC2229] px-4 py-2 text-xs font-bold text-white hover:bg-[#A71D23] transition disabled:opacity-50"
                  >
                    {saving ? 'Creating...' : 'Create Industrial Project'}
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
