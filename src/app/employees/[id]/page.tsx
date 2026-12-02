'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useParams } from 'next/navigation';
import { AppShell } from '@/components/layout/AppShell';
import Link from 'next/link';
import {
  Users,
  Shield,
  FileText,
  UploadCloud,
  Download,
  AlertTriangle,
  CheckCircle2,
  Lock,
  Building,
  CreditCard,
  Briefcase,
  Calendar,
  Phone,
  ArrowLeft,
} from 'lucide-react';

export default function EmployeeDetailPage() {
  const params = useParams();
  const employeeId = params.id as string;

  const [employee, setEmployee] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [uploadModal, setUploadModal] = useState(false);
  const [replaceDocumentId, setReplaceDocumentId] = useState<string | null>(null);
  const [editingProfile, setEditingProfile] = useState(false);
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileForm, setProfileForm] = useState<Record<string, string>>({});
  const [uploadCategory, setUploadCategory] = useState('identity_aadhaar');
  const [documentName, setDocumentName] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState<{ type: string; text: string } | null>(null);
  const [editingPay, setEditingPay] = useState(false);
  const [paySaving, setPaySaving] = useState(false);
  const [payBasis, setPayBasis] = useState<'monthly' | 'daily'>('monthly');
  const [basicPay, setBasicPay] = useState('');
  const [overtimeRatePerHour, setOvertimeRatePerHour] = useState('0');
  const [pfEmployeePercent, setPfEmployeePercent] = useState('0.00');
  const [pfEmployerPercent, setPfEmployerPercent] = useState('0.00');
  const [esiEmployeePercent, setEsiEmployeePercent] = useState('0.00');
  const [esiEmployerPercent, setEsiEmployerPercent] = useState('0.00');

  const fileInputRef = useRef<HTMLInputElement>(null);

  const fetchProfile = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/employees/${employeeId}`);
      if (res.ok) {
        const data = await res.json();
        setEmployee(data.employee);
        setProfileForm(Object.fromEntries(['firstName', 'lastName', 'phone', 'email', 'emergencyContact', 'designation', 'department', 'assignedSite'].map((field) => [field, data.employee[field] ?? ''])));
        setPayBasis(data.employee.salaryStructure?.payBasis === 'daily' ? 'daily' : data.employee.employmentType === 'daily_wage' && !data.employee.salaryStructure ? 'daily' : 'monthly');
        setBasicPay(data.employee.salaryStructure?.basicPay ?? '');
        setOvertimeRatePerHour(data.employee.salaryStructure?.overtimeRatePerHour ?? '0');
        setPfEmployeePercent(data.employee.salaryStructure?.providentFundEmployeePercent ?? '0.00');
        setPfEmployerPercent(data.employee.salaryStructure?.providentFundEmployerPercent ?? '0.00');
        setEsiEmployeePercent(data.employee.salaryStructure?.esiEmployeePercent ?? '0.00');
        setEsiEmployerPercent(data.employee.salaryStructure?.esiEmployerPercent ?? '0.00');
      }
    } catch {
      // Ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (employeeId) {
      fetchProfile();
    }
  }, [employeeId]);

  const handleUploadDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadFile || !documentName) {
      setMessage({ type: 'error', text: 'Please select a file and enter document title.' });
      return;
    }

    setUploading(true);
    const formData = new FormData();
    formData.append('file', uploadFile);
    formData.append('employeeId', employeeId);
    formData.append('category', uploadCategory);
    formData.append('documentName', documentName);
    if (replaceDocumentId) formData.append('replaceDocumentId', replaceDocumentId);
    if (expiryDate) formData.append('expiryDate', expiryDate);

    try {
      const res = await fetch('/api/documents/upload', {
        method: 'POST',
        body: formData,
      });

      const data = await res.json();
      if (!res.ok) {
        setMessage({ type: 'error', text: data.error || 'Failed to upload document.' });
      } else {
        setMessage({ type: 'success', text: 'Document securely vaulted with SHA-256 integrity hash!' });
        setUploadModal(false);
        setReplaceDocumentId(null);
        setDocumentName('');
        setExpiryDate('');
        setUploadFile(null);
        fetchProfile();
      }
    } catch {
      setMessage({ type: 'error', text: 'Network connection failed during upload.' });
    } finally {
      setUploading(false);
    }
  };

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileSaving(true);
    try {
      const res = await fetch(`/api/employees/${employeeId}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(profileForm),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Unable to save profile.');
      setEditingProfile(false);
      setMessage({ type: 'success', text: 'Employee profile updated.' });
      await fetchProfile();
    } catch (error) {
      setMessage({ type: 'error', text: error instanceof Error ? error.message : 'Unable to save profile.' });
    } finally {
      setProfileSaving(false);
    }
  };

  const savePay = async (e: React.FormEvent) => {
    e.preventDefault();
    setPaySaving(true);
    try {
      const res = await fetch(`/api/employees/${employeeId}/pay`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ payBasis, basicPay, overtimeRatePerHour, pfEmployeePercent, pfEmployerPercent, esiEmployeePercent, esiEmployerPercent }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Unable to save pay.');
      setEditingPay(false);
      setMessage({ type: 'success', text: 'Pay terms saved. Review the next payroll calculation before approval.' });
      await fetchProfile();
    } catch (error) {
      setMessage({ type: 'error', text: error instanceof Error ? error.message : 'Unable to save pay.' });
    } finally {
      setPaySaving(false);
    }
  };

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Back Link */}
        <Link
          href="/employees"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-zinc-500 hover:text-[#BC2229] transition"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Workforce Register</span>
        </Link>

        {loading ? (
          <div className="flex h-64 items-center justify-center">
            <div className="h-8 w-8 animate-spin rounded-full border-4 border-[#BC2229] border-t-transparent" />
          </div>
        ) : !employee ? (
          <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-[#BC2229]">
            Employee profile not found.
          </div>
        ) : (
          <>
            {/* Header Profile Card */}
            <div className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm md:p-8">
              <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-zinc-100 px-3 py-1 font-mono text-sm font-bold text-[#BC2229]">
                      {employee.employeeCode}
                    </span>
                    <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800 capitalize">
                      {employee.employmentStatus}
                    </span>
                  </div>
                  <h1 className="mt-3 text-2xl font-black text-[#424143] md:text-3xl">
                    {employee.firstName} {employee.lastName}
                  </h1>
                  <p className="text-sm font-semibold text-zinc-600">
                    {employee.designation} • {employee.department} • {employee.assignedSite}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                {employee.canEditProfile && <button type="button" onClick={() => setEditingProfile(!editingProfile)} className="rounded-xl border border-zinc-300 px-4 py-2.5 text-sm font-bold text-zinc-800 hover:bg-zinc-50">{editingProfile ? 'Cancel edit' : 'Edit profile'}</button>}
                {employee.canManageDocuments && <button
                  onClick={() => { setReplaceDocumentId(null); setDocumentName(''); setUploadModal(true); }}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#BC2229] px-4 py-2.5 text-sm font-bold text-white shadow-md hover:bg-[#A71D23] transition"
                >
                  <UploadCloud className="h-4 w-4" />
                  <span>Vault Document</span>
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
              {editingProfile && employee.canEditProfile && <form onSubmit={saveProfile} className="mt-5 grid gap-3 border-t border-zinc-200 pt-5 sm:grid-cols-2 lg:grid-cols-4">
                {([['firstName', 'First name'], ['lastName', 'Last name'], ['phone', 'Phone'], ['email', 'Email'], ['emergencyContact', 'Emergency contact'], ['designation', 'Designation'], ['department', 'Department'], ['assignedSite', 'Assigned site']] as const).map(([field, label]) => <label key={field} className="text-xs font-bold text-zinc-700">{label}
                  <input type={field === 'email' ? 'email' : 'text'} disabled={field === 'assignedSite' && !employee.canEditAssignment} required={['firstName', 'lastName', 'phone', 'designation', 'department', 'assignedSite'].includes(field)} value={profileForm[field] ?? ''} onChange={(e) => setProfileForm({ ...profileForm, [field]: e.target.value })} className="mt-1 w-full rounded-lg border border-zinc-300 p-2 text-sm font-normal disabled:bg-zinc-100" />
                </label>)}
                <div className="flex items-end"><button disabled={profileSaving} className="rounded-lg bg-[#BC2229] px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{profileSaving ? 'Saving…' : 'Save profile'}</button></div>
                <p className="self-end text-xs text-zinc-500 sm:col-span-2 lg:col-span-3">Pay and bank details are managed separately. Profile changes are recorded in Audit history.</p>
              </form>}
            </div>

            {/* Profile Grid */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              {/* Col 1 & 2: Employment & Banking */}
              <div className="space-y-6 lg:col-span-2">
                {/* Employment Terms */}
                <div className="rounded-xl border border-zinc-200 bg-white p-6 shadow-sm">
                  <h2 className="text-sm font-bold uppercase tracking-wider text-[#424143] mb-4 flex items-center gap-2">
                    <Briefcase className="h-4 w-4 text-[#BC2229]" />
                    <span>Employment & Statutory Terms</span>
                  </h2>

                  <div className="grid grid-cols-2 gap-4 text-xs">
                    <div>
                      <span className="text-zinc-400 block">Employment Type</span>
                      <span className="font-semibold text-zinc-800 capitalize">{employee.employmentType}</span>
                    </div>
                    <div>
                      <span className="text-zinc-400 block">Joining Date</span>
                      <span className="font-semibold text-zinc-800">{employee.joiningDate}</span>
                    </div>
                    <div>
                      <span className="text-zinc-400 block">Contact Phone</span>
                      <span className="font-semibold text-zinc-800">{employee.phone}</span>
                    </div>
                    <div>
                      <span className="text-zinc-400 block">Emergency Contact</span>
                      <span className="font-semibold text-zinc-800">{employee.emergencyContact || 'Not Specified'}</span>
                    </div>
                    <div>
                      <span className="text-zinc-400 block">PAN Identifier</span>
                      <span className="font-mono font-semibold text-zinc-800">{employee.panNumber || 'N/A'}</span>
                    </div>
                    <div>
                      <span className="text-zinc-400 block">UAN (PF Number)</span>
                      <span className="font-mono font-semibold text-zinc-800">{employee.uanNumber || 'N/A'}</span>
                    </div>
                  </div>
                </div>

                {/* Banking & Disbursal */}
                <div className="rounded-xl border border-zinc-200 bg-white p-6 shadow-sm">
                  <h2 className="text-sm font-bold uppercase tracking-wider text-[#424143] mb-4 flex items-center gap-2">
                    <CreditCard className="h-4 w-4 text-[#BC2229]" />
                    <span>Disbursement Account (Private & Redacted)</span>
                  </h2>

                  <div className="grid grid-cols-3 gap-4 text-xs">
                    <div>
                      <span className="text-zinc-400 block">Bank Name</span>
                      <span className="font-semibold text-zinc-800">{employee.bankName || 'Not Set'}</span>
                    </div>
                    <div>
                      <span className="text-zinc-400 block">Account Number</span>
                      <span className="font-mono font-semibold text-zinc-800">{employee.bankAccountNumber}</span>
                    </div>
                    <div>
                      <span className="text-zinc-400 block">IFSC Code</span>
                      <span className="font-mono font-semibold text-zinc-800">{employee.bankIfsc}</span>
                    </div>
                  </div>
                </div>

                {/* Pay terms are private to the employee and authorized payroll roles. */}
                {(employee.salaryStructure || employee.canManagePay) && (
                  <div className="rounded-xl border border-zinc-200 bg-white p-6 shadow-sm">
                    <div className="mb-3 flex items-center justify-between gap-3">
                      <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-[#424143]">
                        <Shield className="h-4 w-4 text-emerald-700" /> Pay & wage details
                      </h2>
                      {employee.canManagePay && <button type="button" onClick={() => setEditingPay(!editingPay)} className="rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-bold text-zinc-800 hover:bg-zinc-50">{editingPay ? 'Cancel' : employee.salaryStructure ? 'Change pay' : 'Set pay'}</button>}
                    </div>
                    {!employee.salaryStructure && <p className="text-sm text-amber-800">No pay rate is set. Company payroll cannot be calculated until HR or an administrator sets this employee’s pay.</p>}
                    {employee.salaryStructure && <>
                    <p className="mb-3 text-xs text-zinc-500">Effective from {employee.salaryStructure.effectiveFrom}. Existing approved payslips are unchanged.</p>

                    <div className="grid grid-cols-3 gap-4 text-xs">
                      <div>
                        <span className="text-zinc-400 block">{employee.salaryStructure.payBasis === 'daily' ? 'Daily wage' : 'Monthly basic salary'}</span>
                        <span className="font-bold text-zinc-800">₹{employee.salaryStructure.basicPay}/{employee.salaryStructure.payBasis === 'daily' ? 'day' : 'month'}</span>
                      </div>
                      <div>
                        <span className="text-zinc-400 block">PF Contribution</span>
                        <span className="font-semibold text-zinc-700">{employee.salaryStructure.providentFundEmployeePercent}% Employee / {employee.salaryStructure.providentFundEmployerPercent}% Employer</span>
                      </div>
                      <div>
                        <span className="text-zinc-400 block">ESI Contribution</span>
                        <span className="font-semibold text-zinc-700">{employee.salaryStructure.esiEmployeePercent}% Employee / {employee.salaryStructure.esiEmployerPercent}% Employer</span>
                      </div>
                      <div>
                        <span className="text-zinc-400 block">Overtime Rate</span>
                        <span className="font-bold text-[#BC2229]">₹{employee.salaryStructure.overtimeRatePerHour}/hr</span>
                      </div>
                    </div>
                    </>}
                    {editingPay && employee.canManagePay && <form onSubmit={savePay} className="mt-5 grid gap-3 border-t border-zinc-200 pt-4 text-sm sm:grid-cols-2">
                      <label className="font-semibold text-zinc-700">Pay type
                        <select value={payBasis} onChange={(e) => setPayBasis(e.target.value as 'monthly' | 'daily')} className="mt-1 w-full rounded-lg border border-zinc-300 bg-white p-2"><option value="monthly">Monthly salary</option><option value="daily">Daily wage</option></select>
                      </label>
                      <label className="font-semibold text-zinc-700">{payBasis === 'daily' ? 'Basic wage per day (₹)' : 'Basic salary per month (₹)'}
                        <input type="number" min="0.01" step="0.01" required value={basicPay} onChange={(e) => setBasicPay(e.target.value)} className="mt-1 w-full rounded-lg border border-zinc-300 p-2" />
                      </label>
                      <label className="font-semibold text-zinc-700">Overtime rate per hour (₹)
                        <input type="number" min="0" step="0.01" required value={overtimeRatePerHour} onChange={(e) => setOvertimeRatePerHour(e.target.value)} className="mt-1 w-full rounded-lg border border-zinc-300 p-2" />
                      </label>
                      {([
                        ['PF employee (%)', pfEmployeePercent, setPfEmployeePercent],
                        ['PF employer (%)', pfEmployerPercent, setPfEmployerPercent],
                        ['ESI employee (%)', esiEmployeePercent, setEsiEmployeePercent],
                        ['ESI employer (%)', esiEmployerPercent, setEsiEmployerPercent],
                      ] as const).map(([label, value, setValue]) => <label key={label} className="font-semibold text-zinc-700">{label}<input type="number" min="0" max="100" step="0.01" required value={value} onChange={e => setValue(e.target.value)} className="mt-1 w-full rounded-lg border border-zinc-300 p-2" /></label>)}
                      <div className="flex items-end"><button disabled={paySaving} className="rounded-lg bg-[#BC2229] px-4 py-2 font-bold text-white disabled:opacity-50">{paySaving ? 'Saving…' : 'Save pay details'}</button></div>
                      <p className="sm:col-span-2 text-xs text-zinc-500">Monthly pay is prorated by payable days. Daily wage is multiplied by payable days. Previously approved payslips are unchanged.</p>
                    </form>}
                  </div>
                )}
              </div>

              {/* Col 3: Document Vault Register */}
              <div className="space-y-6">
                <div className="rounded-xl border border-zinc-200 bg-white p-6 shadow-sm">
                  <div className="flex items-center justify-between mb-4">
                    <h2 className="text-sm font-bold uppercase tracking-wider text-[#424143] flex items-center gap-2">
                      <Lock className="h-4 w-4 text-[#F89F35]" />
                      <span>Document Vault</span>
                    </h2>
                    <span className="text-xs text-zinc-400">{employee.documents?.length || 0} Files</span>
                  </div>

                  {!employee.documents || employee.documents.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-zinc-200 p-6 text-center text-xs text-zinc-400">
                      No vaulted records yet. Click "Vault Document" above to archive contracts, ID or medical fitness certificates.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {employee.documents.map((doc: any) => (
                        <div
                          key={doc.id}
                          className="rounded-lg border border-zinc-200 p-3 text-xs hover:border-zinc-300 transition"
                        >
                          <div className="flex items-start justify-between">
                            <span className="font-bold text-zinc-800">{doc.documentName}</span>
                            <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-600 uppercase">
                              {doc.category.replace('_', ' ')}
                            </span>
                          </div>
                          <span className="text-[10px] text-zinc-500">Version {doc.version}{employee.documents.some((item: any) => item.previousVersionId === doc.id) ? ' · Earlier version' : ' · Current version'}</span>

                          <div className="mt-1 text-[11px] text-zinc-500 space-y-0.5">
                            <p>File: {doc.fileName} ({(doc.fileSize / 1024).toFixed(1)} KB)</p>
                            <p>Date: {doc.documentDate} {doc.expiryDate && `• Expires: ${doc.expiryDate}`}</p>
                          </div>

                          <div className="mt-2 flex items-center justify-between border-t border-zinc-100 pt-2">
                            <span className="font-mono text-[9px] text-zinc-400 truncate max-w-[140px]">
                              SHA: {doc.id.substring(0, 12)}...
                            </span>
                            <div className="flex items-center gap-3">
                            {employee.canManageDocuments && !employee.documents.some((item: any) => item.previousVersionId === doc.id) && <button type="button" onClick={() => { setReplaceDocumentId(doc.id); setUploadCategory(doc.category); setDocumentName(doc.documentName); setUploadModal(true); }} className="font-bold text-zinc-700 hover:underline">Replace</button>}
                            <a
                              href={`/api/documents/${doc.id}/download`}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 font-bold text-[#BC2229] hover:underline"
                            >
                              <Download className="h-3 w-3" />
                              <span>Download</span>
                            </a>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="mt-4 rounded-lg bg-zinc-50 p-2.5 text-[11px] text-zinc-500">
                    <span className="font-semibold text-zinc-700 block">5-Year Retention Compliance:</span>
                    Files are protected from premature permanent deletion until statutory expiry.
                  </div>
                </div>
              </div>
            </div>
          </>
        )}

        {/* Upload Modal */}
        {uploadModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
            <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
              <h3 className="text-lg font-bold text-[#424143]">{replaceDocumentId ? 'Replace employee document' : 'Vault employee document'}</h3>
              <p className="mt-1 text-xs text-zinc-500">
                {replaceDocumentId ? 'Upload the new file. The earlier version is retained and remains downloadable.' : 'Encrypted storage with SHA-256 integrity hash and access permissions.'}
              </p>

              <form onSubmit={handleUploadDocument} className="mt-4 space-y-4 text-xs">
                <div>
                  <label className="block font-bold text-zinc-700 mb-1">Document Category *</label>
                  <select
                    value={uploadCategory}
                    onChange={(e) => setUploadCategory(e.target.value)}
                    className="w-full rounded border border-zinc-300 p-2 text-sm bg-white"
                  >
                    <option value="identity_aadhaar">Aadhaar Card / ID Proof</option>
                    <option value="identity_pan">PAN Card</option>
                    <option value="identity_driving_licence">Driving Licence</option>
                    <option value="identity_espp">ESPP Document</option>
                    <option value="employment_contract">Employment Contract</option>
                    <option value="bank_passbook">Bank Passbook / Cancelled Cheque</option>
                    <option value="certificate_qualification">Welder / Fitter Qualification Certificate</option>
                    <option value="medical_fitness">Medical Fitness Certificate</option>
                    <option value="safety_induction">Shopfloor Safety Induction Acknowledgement</option>
                    <option value="other">Other Official Document</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-zinc-700 mb-1">Document Title *</label>
                  <input
                    type="text"
                    required
                    value={documentName}
                    onChange={(e) => setDocumentName(e.target.value)}
                    placeholder="e.g. Certified TIG Welder EN 287 Certificate"
                    className="w-full rounded border border-zinc-300 p-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block font-bold text-zinc-700 mb-1">Expiry Date (If Applicable)</label>
                  <input
                    type="date"
                    value={expiryDate}
                    onChange={(e) => setExpiryDate(e.target.value)}
                    className="w-full rounded border border-zinc-300 p-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block font-bold text-zinc-700 mb-1">Select File (PDF, JPG, PNG) *</label>
                  <input
                    ref={fileInputRef}
                    type="file"
                    required
                    accept=".pdf,image/jpeg,image/png,image/webp"
                    onChange={(e) => {
                      if (e.target.files && e.target.files[0]) {
                        setUploadFile(e.target.files[0]);
                      }
                    }}
                    className="w-full rounded border border-zinc-300 p-2 text-sm"
                  />
                  <p className="mt-1 text-[11px] text-zinc-400">
                    Max size: 10MB. File signatures and magic bytes are verified on server.
                  </p>
                </div>

                <div className="flex justify-end gap-2 pt-4 border-t border-zinc-200">
                  <button
                    type="button"
                    onClick={() => { setUploadModal(false); setReplaceDocumentId(null); }}
                    className="rounded border border-zinc-300 px-4 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={uploading || !uploadFile}
                    className="rounded bg-[#BC2229] px-4 py-2 text-xs font-bold text-white hover:bg-[#A71D23] transition disabled:opacity-50"
                  >
                    {uploading ? 'Vaulting...' : 'Upload & Encrypt'}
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
