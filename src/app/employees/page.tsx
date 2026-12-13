'use client';

import React, { useState, useEffect } from 'react';
import { AppShell } from '@/components/layout/AppShell';
import Link from 'next/link';
import { MetricCard, WorkflowSteps } from '@/components/workspace/WorkspaceUI';
import {
  Users,
  UserPlus,
  Search,
  Filter,
  Building,
  Mail,
  Phone,
  ArrowRight,
  ShieldAlert,
  CheckCircle2,
  XCircle,
} from 'lucide-react';

export default function EmployeesPage() {
  const [employees, setEmployees] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('ALL');
  const [siteFilter, setSiteFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [canManage, setCanManage] = useState(false);
  const [userRole, setUserRole] = useState('');
  const [managedProjects, setManagedProjects] = useState<{ id: string; projectCode: string; name: string; siteLocation: string }[]>([]);
  const [supervisorSite, setSupervisorSite] = useState('');
  const [isSupervisor, setIsSupervisor] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);

  // New employee form state
  const [newEmp, setNewEmp] = useState({
    firstName: '',
    lastName: '',
    phone: '',
    email: '',
    designation: '',
    department: 'Fabrication',
    assignedSite: '',
    assignedProjectId: '',
    employmentType: 'permanent',
    joiningDate: new Date().toISOString().split('T')[0],
    createAccount: true,
  });
  useEffect(() => { fetch('/api/auth/me').then(r => r.json()).then(data => {
    setUserRole(data.user?.role || '');
    if (data.user?.role === 'project_manager') {
      setNewEmp(current => ({ ...current, createAccount: false }));
      fetch('/api/projects').then(r => r.json()).then(result => setManagedProjects(result.projects || [])).catch(() => {});
    }
    if (data.user?.role === 'supervisor') {
      setIsSupervisor(true);
      setSupervisorSite(data.user.assignedSite || '');
      setNewEmp(current => ({ ...current, assignedSite: data.user.assignedSite || '', createAccount: false }));
    }
  }).catch(() => {}); }, []);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [createdCredentials, setCreatedCredentials] = useState<{ username: string; temporaryPassword: string } | null>(null);
  const [documents, setDocuments] = useState<{
    aadhaar: File | null;
    pan: File | null;
    drivingLicence: File | null;
    espp: File | null;
  }>({ aadhaar: null, pan: null, drivingLicence: null, espp: null });

  const fetchEmployees = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/employees');
      if (res.ok) {
        const data = await res.json();
        setEmployees(data.employees || []);
        setCanManage(Boolean(data.access?.create));
      } else { setErrorMsg('Could not load employees. Please check your access and try again.'); }
    } catch {
      setErrorMsg('Could not load employees. Please refresh and try again.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchEmployees();
  }, []);

  const handleCreateEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg(null);

    try {
      if (!documents.aadhaar) {
        setErrorMsg('Aadhaar Card document is mandatory.');
        return;
      }
      const formData = new FormData();
      formData.append('employee', JSON.stringify(newEmp));
      formData.append('aadhaarDocument', documents.aadhaar);
      if (documents.pan) formData.append('panDocument', documents.pan);
      if (documents.drivingLicence) formData.append('drivingLicenceDocument', documents.drivingLicence);
      if (documents.espp) formData.append('esppDocument', documents.espp);

      const res = await fetch('/api/employees', {
        method: 'POST',
        body: formData,
      });

      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Failed to onboard employee.');
      } else {
        setCreatedCredentials(data.credentials || null);
        setShowAddModal(false);
        setNewEmp({
          firstName: '',
          lastName: '',
          phone: '',
          email: '',
          designation: '',
          department: 'Fabrication',
          assignedSite: supervisorSite,
          assignedProjectId: '',
          employmentType: 'permanent',
          joiningDate: new Date().toISOString().split('T')[0],
          createAccount: !['supervisor', 'project_manager'].includes(userRole),
        });
        setDocuments({ aadhaar: null, pan: null, drivingLicence: null, espp: null });
        fetchEmployees();
      }
    } catch {
      setErrorMsg('Network error while saving employee.');
    } finally {
      setSaving(false);
    }
  };

  const filteredEmployees = employees.filter((emp) => {
    const matchesSearch =
      emp.employeeCode.toLowerCase().includes(searchTerm.toLowerCase()) ||
      emp.firstName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      emp.lastName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      emp.designation.toLowerCase().includes(searchTerm.toLowerCase());

    const matchesDept = departmentFilter === 'ALL' || emp.department === departmentFilter;

    return matchesSearch && matchesDept && (!siteFilter || emp.assignedSite === siteFilter) && (!statusFilter || emp.employmentStatus === statusFilter);
  });

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <h1 className="text-2xl font-black text-[#424143] md:text-3xl">Employees</h1>
            <p className="mt-1 text-sm text-zinc-500">
              Keep employee details, site assignments and required documents together.
            </p>
          </div>

          {canManage && <button
            onClick={() => setShowAddModal(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-[#BC2229] px-4 py-2.5 text-sm font-bold text-white shadow-md hover:bg-[#A71D23] transition"
          >
            <UserPlus className="h-4 w-4" />
            <span>Add employee</span>
          </button>}
        </div>

        {createdCredentials && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
            <div className="flex items-start justify-between gap-4"><div><p className="font-black">Employee login created — copy this one-time password now</p><p className="mt-2">Username: <code className="rounded bg-white px-2 py-1 font-bold">{createdCredentials.username}</code></p><p className="mt-2">Temporary password: <code className="rounded bg-white px-2 py-1 font-bold">{createdCredentials.temporaryPassword}</code></p><p className="mt-2 text-xs">Give it privately to the employee and ask them to use Change Password after signing in.</p></div><button onClick={() => setCreatedCredentials(null)} className="font-bold text-amber-900">Dismiss</button></div>
          </div>
        )}

        <WorkflowSteps steps={['Add employee details', 'Attach required documents', 'Set up login access']} />
        {errorMsg && !showAddModal && <p role="alert" className="rounded-lg bg-red-50 p-4 text-sm text-red-700">{errorMsg}</p>}
        <div className="workspace-metrics"><MetricCard label="Employee records" value={employees.length} detail="All records available to your role" /><MetricCard label="Active" value={employees.filter(e => e.employmentStatus === 'active').length} detail="Currently active employees" /><MetricCard label="Daily wage" value={employees.filter(e => e.employmentType === 'daily_wage').length} detail="Employees paid by day" /><MetricCard label="Assigned sites" value={new Set(employees.map(e => e.assignedSite)).size} detail="Sites in the employee register" /></div>
        {/* Filters Bar */}
        <div className="flex flex-col gap-3 rounded-xl border border-zinc-200 bg-white p-4 shadow-sm md:flex-row md:items-center md:justify-between">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-zinc-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search by Employee Code, Name, or Designation..."
              className="w-full rounded-lg border border-zinc-300 py-2 pl-10 pr-4 text-sm focus:border-[#BC2229] focus:outline-none"
            />
          </div>

          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-zinc-500 uppercase">Department:</span>
            <select
              value={departmentFilter}
              onChange={(e) => setDepartmentFilter(e.target.value)}
              className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-700 focus:border-[#BC2229] focus:outline-none"
            >
              <option value="ALL">All Departments</option>
              <option value="Fabrication">Fabrication</option>
              <option value="Welding">Welding</option>
              <option value="Assembly">Assembly</option>
              <option value="Quality Control">Quality Control</option>
              <option value="Engineering">Engineering</option>
            </select>
          </div>
        </div>

        {!loading && employees.length > 0 && filteredEmployees.length === 0 && <p role="status" className="workspace-empty">No employees match these filters. Try another name, department or site.</p>}
        {/* Employee register */}
        {loading ? (
          <div className="flex h-64 items-center justify-center">
            <div className="h-8 w-8 animate-spin rounded-full border-4 border-[#BC2229] border-t-transparent" />
          </div>
        ) : employees.length === 0 ? (
          <div className="rounded-xl border border-zinc-200 bg-white p-12 text-center text-sm text-zinc-500">
            No employees yet. Add your first employee to begin.
          </div>
        ) : (
          <section className="workspace-panel">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b p-4"><p className="text-xs text-zinc-500">{filteredEmployees.length} employee records</p><div className="flex flex-wrap gap-2"><select aria-label="Employee site" value={siteFilter} onChange={e => setSiteFilter(e.target.value)} className="max-w-full rounded-lg border px-3 py-2 text-xs"><option value="">All sites</option>{[...new Set(employees.map(e => e.assignedSite))].map(site => <option key={site}>{site}</option>)}</select><select aria-label="Employment status" value={statusFilter} onChange={e => setStatusFilter(e.target.value)} className="rounded-lg border px-3 py-2 text-xs"><option value="">All statuses</option>{['active', 'on_leave', 'resigned', 'terminated', 'retired'].map(s => <option key={s} value={s}>{s.replaceAll('_', ' ')}</option>)}</select></div></div>
            <div className="overflow-x-auto"><table className="workspace-table"><thead><tr><th>Employee</th><th>Role / department</th><th>Site</th><th>Employment</th><th>Contact</th><th>Status</th><th><span className="sr-only">Profile</span></th></tr></thead><tbody>{filteredEmployees.map(emp => <tr key={emp.id}><td><Link className="font-semibold hover:text-red-700" href={'/employees/' + emp.id}>{emp.firstName} {emp.lastName}</Link><p className="mt-1 text-[11px] text-zinc-500">{emp.employeeCode}</p></td><td>{emp.designation}<p className="mt-1 text-[11px] text-zinc-500">{emp.department}</p></td><td>{emp.assignedSite}</td><td className="capitalize">{emp.employmentType.replaceAll('_', ' ')}</td><td className="whitespace-nowrap">{emp.phone}</td><td><span className={'workspace-badge ' + (emp.employmentStatus === 'active' ? 'good' : '')}>{emp.employmentStatus.replaceAll('_', ' ')}</span></td><td><Link href={'/employees/' + emp.id} className="font-semibold text-red-700">View profile →</Link></td></tr>)}</tbody></table></div>
          </section>
        )}

        {/* Onboarding Modal */}
        {showAddModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
            <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl overflow-y-auto max-h-[90vh]">
              <h3 className="text-lg font-bold text-[#424143]">Add an employee</h3>
              <p className="mt-0.5 text-xs text-zinc-500">
                Enter their details and attach an Aadhaar document. PAN can be added now or later. An employee code is created automatically.
              </p>

              {errorMsg && (
                <div className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                  {errorMsg}
                </div>
              )}
              {userRole === 'project_manager' && managedProjects.length === 0 && <p className="mt-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">No project is assigned to your account. Ask an administrator to assign your project on its detail page.</p>}
              {isSupervisor && !supervisorSite && <p className="mt-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">Your account needs a linked employee profile with an assigned site before you can add workers.</p>}

              <form onSubmit={handleCreateEmployee} className="mt-4 space-y-4 text-xs">
                <div className="grid grid-cols-2 gap-3">
                  {userRole === 'project_manager' && <label className="col-span-2 block font-bold text-zinc-700">Project *<select required value={newEmp.assignedProjectId} onChange={e => { const project = managedProjects.find(p => p.id === e.target.value); setNewEmp(current => ({ ...current, assignedProjectId: e.target.value, assignedSite: project?.siteLocation || '' })); }} className="mt-1 w-full rounded border border-zinc-300 bg-white p-2 text-sm"><option value="">Choose an assigned project</option>{managedProjects.map(p => <option key={p.id} value={p.id}>{p.projectCode} · {p.name} · {p.siteLocation}</option>)}</select></label>}
                  <div>
                    <label className="block font-bold text-zinc-700 mb-1">First Name *</label>
                    <input
                      type="text"
                      required
                      value={newEmp.firstName}
                      onChange={(e) => setNewEmp({ ...newEmp, firstName: e.target.value })}
                      placeholder="e.g. Ramesh"
                      className="w-full rounded border border-zinc-300 p-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-zinc-700 mb-1">Last Name *</label>
                    <input
                      type="text"
                      required
                      value={newEmp.lastName}
                      onChange={(e) => setNewEmp({ ...newEmp, lastName: e.target.value })}
                      placeholder="e.g. Kumar"
                      className="w-full rounded border border-zinc-300 p-2 text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-zinc-700 mb-1">Phone Number *</label>
                    <input
                      type="text"
                      required
                      value={newEmp.phone}
                      onChange={(e) => setNewEmp({ ...newEmp, phone: e.target.value })}
                      placeholder="+91 98765 43210"
                      className="w-full rounded border border-zinc-300 p-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-zinc-700 mb-1">Email (Optional)</label>
                    <input
                      type="email"
                      value={newEmp.email}
                      onChange={(e) => setNewEmp({ ...newEmp, email: e.target.value })}
                      placeholder="Optional for workers"
                      className="w-full rounded border border-zinc-300 p-2 text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-zinc-700 mb-1">Role / trade *</label>
                    <input
                      type="text"
                      required
                      value={newEmp.designation}
                      onChange={(e) => setNewEmp({ ...newEmp, designation: e.target.value })}
                      placeholder="e.g. Fitter, welder, rigger, helper or kalasi"
                      className="w-full rounded border border-zinc-300 p-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-zinc-700 mb-1">Department *</label>
                    <select
                      value={newEmp.department}
                      onChange={(e) => setNewEmp({ ...newEmp, department: e.target.value })}
                      className="w-full rounded border border-zinc-300 p-2 text-sm bg-white"
                    >
                      <option value="Fabrication">Fabrication</option>
                      <option value="Welding">Welding</option>
                      <option value="Assembly">Assembly</option>
                      <option value="Quality Control">Quality Control</option>
                      <option value="Engineering">Engineering</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-zinc-700 mb-1">Assigned Site *</label>
                    <input
                      required
                      placeholder="Enter the assigned site"
                      value={newEmp.assignedSite}
                      onChange={(e) => setNewEmp({ ...newEmp, assignedSite: e.target.value })}
                      readOnly={isSupervisor || userRole === 'project_manager'}
                      className="w-full rounded border border-zinc-300 p-2 text-sm bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-zinc-700 mb-1">Joining Date *</label>
                    <input
                      type="date"
                      required
                      value={newEmp.joiningDate}
                      onChange={(e) => setNewEmp({ ...newEmp, joiningDate: e.target.value })}
                      className="w-full rounded border border-zinc-300 p-2 text-sm"
                    />
                  </div>
                </div>

                <div className="rounded-xl border border-amber-300 bg-amber-50 p-4">
                  <h4 className="font-bold text-[#424143]">Identity & statutory documents</h4>
                  <p className="mt-1 text-[11px] text-zinc-600">JPG, PNG, WEBP, or PDF; maximum 10 MB per file.</p>
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    <label className="font-bold text-zinc-700">
                      Aadhaar Card *
                      <input
                        type="file"
                        required
                        accept="image/jpeg,image/png,image/webp,application/pdf"
                        onChange={(event) => setDocuments({ ...documents, aadhaar: event.target.files?.[0] || null })}
                        className="mt-1 block w-full rounded border border-zinc-300 bg-white p-2 font-normal"
                      />
                    </label>
                    <label className="font-bold text-zinc-700">
                      PAN Card (Optional)
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp,application/pdf"
                        onChange={(event) => setDocuments({ ...documents, pan: event.target.files?.[0] || null })}
                        className="mt-1 block w-full rounded border border-zinc-300 bg-white p-2 font-normal"
                      />
                    </label>
                    <label className="font-bold text-zinc-700">
                      Driving Licence (Optional)
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp,application/pdf"
                        onChange={(event) => setDocuments({ ...documents, drivingLicence: event.target.files?.[0] || null })}
                        className="mt-1 block w-full rounded border border-zinc-300 bg-white p-2 font-normal"
                      />
                    </label>
                    <label className="font-bold text-zinc-700">
                      ESPP (Optional)
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp,application/pdf"
                        onChange={(event) => setDocuments({ ...documents, espp: event.target.files?.[0] || null })}
                        className="mt-1 block w-full rounded border border-zinc-300 bg-white p-2 font-normal"
                      />
                    </label>
                  </div>
                </div>

                {!['supervisor', 'project_manager'].includes(userRole) && <div className="flex items-center gap-2 pt-2">
                  <input
                    type="checkbox"
                    id="createAccountCheck"
                    checked={newEmp.createAccount}
                    onChange={(e) => setNewEmp({ ...newEmp, createAccount: e.target.checked })}
                    className="h-4 w-4 rounded border-zinc-300 text-[#BC2229]"
                  />
                  <label htmlFor="createAccountCheck" className="text-zinc-700">
                    Enable portal login account (ID sign-in: <span className="font-mono text-[#BC2229]">DTF-Code</span>)
                  </label>
                </div>}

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
                    {saving ? 'Onboarding...' : 'Complete Onboarding'}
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
