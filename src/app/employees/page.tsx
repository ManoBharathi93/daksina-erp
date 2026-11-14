'use client';

import React, { useState, useEffect } from 'react';
import { AppShell } from '@/components/layout/AppShell';
import Link from 'next/link';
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
  const [showAddModal, setShowAddModal] = useState(false);

  // New employee form state
  const [newEmp, setNewEmp] = useState({
    firstName: '',
    lastName: '',
    phone: '',
    email: '',
    designation: '',
    department: 'Fabrication',
    assignedSite: 'Main Plant - Chennai',
    employmentType: 'permanent',
    joiningDate: new Date().toISOString().split('T')[0],
    createAccount: true,
  });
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
      }
    } catch {
      // Ignore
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
      if (!documents.aadhaar || !documents.pan) {
        setErrorMsg('Aadhaar Card and PAN Card documents are mandatory.');
        return;
      }
      const formData = new FormData();
      formData.append('employee', JSON.stringify(newEmp));
      formData.append('aadhaarDocument', documents.aadhaar);
      formData.append('panDocument', documents.pan);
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
          assignedSite: 'Main Plant - Chennai',
          employmentType: 'permanent',
          joiningDate: new Date().toISOString().split('T')[0],
          createAccount: true,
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

    return matchesSearch && matchesDept;
  });

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <h1 className="text-2xl font-black text-[#424143] md:text-3xl">Workforce Register</h1>
            <p className="mt-1 text-sm text-zinc-500">
              Daksina Techno Fab • Employee profiles, secure document vault, and onboarding
            </p>
          </div>

          <button
            onClick={() => setShowAddModal(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-[#BC2229] px-4 py-2.5 text-sm font-bold text-white shadow-md hover:bg-[#A71D23] transition"
          >
            <UserPlus className="h-4 w-4" />
            <span>Onboard Employee</span>
          </button>
        </div>

        {createdCredentials && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
            <div className="flex items-start justify-between gap-4"><div><p className="font-black">Employee login created — copy this one-time password now</p><p className="mt-2">Username: <code className="rounded bg-white px-2 py-1 font-bold">{createdCredentials.username}</code></p><p className="mt-2">Temporary password: <code className="rounded bg-white px-2 py-1 font-bold">{createdCredentials.temporaryPassword}</code></p><p className="mt-2 text-xs">Give it privately to the employee and ask them to use Change Password after signing in.</p></div><button onClick={() => setCreatedCredentials(null)} className="font-bold text-amber-900">Dismiss</button></div>
          </div>
        )}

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

          <div className="flex items-center gap-2">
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

        {/* Employee Cards Grid */}
        {loading ? (
          <div className="flex h-64 items-center justify-center">
            <div className="h-8 w-8 animate-spin rounded-full border-4 border-[#BC2229] border-t-transparent" />
          </div>
        ) : filteredEmployees.length === 0 ? (
          <div className="rounded-xl border border-zinc-200 bg-white p-12 text-center text-sm text-zinc-500">
            No employees found matching filter criteria.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {filteredEmployees.map((emp) => (
              <div
                key={emp.id}
                className="overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-sm hover:shadow-md transition flex flex-col justify-between"
              >
                <div className="p-5">
                  <div className="flex items-start justify-between">
                    <div>
                      <span className="rounded bg-zinc-100 px-2.5 py-0.5 text-xs font-mono font-bold text-[#BC2229]">
                        {emp.employeeCode}
                      </span>
                      <h3 className="mt-2 text-base font-bold text-[#424143]">
                        {emp.firstName} {emp.lastName}
                      </h3>
                      <p className="text-xs font-semibold text-zinc-600">{emp.designation}</p>
                    </div>

                    <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800 capitalize">
                      {emp.employmentStatus}
                    </span>
                  </div>

                  <div className="mt-4 space-y-1.5 border-t border-zinc-100 pt-3 text-xs text-zinc-500">
                    <p className="flex items-center gap-2">
                      <Building className="h-3.5 w-3.5 text-zinc-400" />
                      <span>{emp.department} • {emp.assignedSite}</span>
                    </p>
                    <p className="flex items-center gap-2">
                      <Phone className="h-3.5 w-3.5 text-zinc-400" />
                      <span>{emp.phone}</span>
                    </p>
                    {emp.salaryStructure && (
                      <p className="font-semibold text-zinc-700">
                        Grade: {emp.salaryStructure.name}
                      </p>
                    )}
                  </div>
                </div>

                <div className="border-t border-zinc-100 bg-zinc-50 px-5 py-3 flex items-center justify-between text-xs">
                  <span className="text-zinc-500">Joined: {emp.joiningDate}</span>
                  <Link
                    href={`/employees/${emp.id}`}
                    className="inline-flex items-center gap-1 font-bold text-[#BC2229] hover:text-[#A71D23]"
                  >
                    <span>View Profile</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Onboarding Modal */}
        {showAddModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
            <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl overflow-y-auto max-h-[90vh]">
              <h3 className="text-lg font-bold text-[#424143]">Onboard New Frontline Employee</h3>
              <p className="mt-0.5 text-xs text-zinc-500">
                System will generate sequential DTF code and link 5-year retention lifecycle.
              </p>

              {errorMsg && (
                <div className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                  {errorMsg}
                </div>
              )}

              <form onSubmit={handleCreateEmployee} className="mt-4 space-y-4 text-xs">
                <div className="grid grid-cols-2 gap-3">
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
                    <label className="block font-bold text-zinc-700 mb-1">Designation *</label>
                    <input
                      type="text"
                      required
                      value={newEmp.designation}
                      onChange={(e) => setNewEmp({ ...newEmp, designation: e.target.value })}
                      placeholder="e.g. Heavy Arc Welder"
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
                    <select
                      value={newEmp.assignedSite}
                      onChange={(e) => setNewEmp({ ...newEmp, assignedSite: e.target.value })}
                      className="w-full rounded border border-zinc-300 p-2 text-sm bg-white"
                    >
                      <option value="Main Plant - Chennai">Main Plant - Chennai</option>
                      <option value="Site A - Sriperumbudur">Site A - Sriperumbudur</option>
                      <option value="Site B - Oragadam">Site B - Oragadam</option>
                    </select>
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
                      PAN Card *
                      <input
                        type="file"
                        required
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

                <div className="flex items-center gap-2 pt-2">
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
