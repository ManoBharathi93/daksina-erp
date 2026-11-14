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
  const [uploadCategory, setUploadCategory] = useState('identity_aadhaar');
  const [documentName, setDocumentName] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState<{ type: string; text: string } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const fetchProfile = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/employees/${employeeId}`);
      if (res.ok) {
        const data = await res.json();
        setEmployee(data.employee);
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

                {employee.canManageDocuments && <button
                  onClick={() => setUploadModal(true)}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#BC2229] px-4 py-2.5 text-sm font-bold text-white shadow-md hover:bg-[#A71D23] transition"
                >
                  <UploadCloud className="h-4 w-4" />
                  <span>Vault Document</span>
                </button>}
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

                {/* Salary Structure Reference (If Authorized) */}
                {employee.salaryStructure && (
                  <div className="rounded-xl border border-zinc-200 bg-white p-6 shadow-sm">
                    <h2 className="text-sm font-bold uppercase tracking-wider text-[#424143] mb-3 flex items-center gap-2">
                      <Shield className="h-4 w-4 text-emerald-700" />
                      <span>Configured Salary Structure: {employee.salaryStructure.name}</span>
                    </h2>

                    <div className="grid grid-cols-3 gap-4 text-xs">
                      <div>
                        <span className="text-zinc-400 block">Basic Pay</span>
                        <span className="font-bold text-zinc-800">₹{employee.salaryStructure.basicPay}</span>
                      </div>
                      <div>
                        <span className="text-zinc-400 block">Dearness Allowance (DA)</span>
                        <span className="font-bold text-zinc-800">₹{employee.salaryStructure.dearnessAllowance}</span>
                      </div>
                      <div>
                        <span className="text-zinc-400 block">House Rent Allowance (HRA)</span>
                        <span className="font-bold text-zinc-800">₹{employee.salaryStructure.houseRentAllowance}</span>
                      </div>
                      <div>
                        <span className="text-zinc-400 block">PF Contribution</span>
                        <span className="font-semibold text-zinc-700">12.00% Employee / 12.00% Employer</span>
                      </div>
                      <div>
                        <span className="text-zinc-400 block">ESI Contribution</span>
                        <span className="font-semibold text-zinc-700">{employee.salaryStructure.esiEmployeePercent}%</span>
                      </div>
                      <div>
                        <span className="text-zinc-400 block">Overtime Rate</span>
                        <span className="font-bold text-[#BC2229]">₹{employee.salaryStructure.overtimeRatePerHour}/hr</span>
                      </div>
                    </div>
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

                          <div className="mt-1 text-[11px] text-zinc-500 space-y-0.5">
                            <p>File: {doc.fileName} ({(doc.fileSize / 1024).toFixed(1)} KB)</p>
                            <p>Date: {doc.documentDate} {doc.expiryDate && `• Expires: ${doc.expiryDate}`}</p>
                          </div>

                          <div className="mt-2 flex items-center justify-between border-t border-zinc-100 pt-2">
                            <span className="font-mono text-[9px] text-zinc-400 truncate max-w-[140px]">
                              SHA: {doc.id.substring(0, 12)}...
                            </span>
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
              <h3 className="text-lg font-bold text-[#424143]">Vault Employee Document</h3>
              <p className="mt-1 text-xs text-zinc-500">
                Encrypted storage with SHA-256 integrity hash and access permissions.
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
                    onClick={() => setUploadModal(false)}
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
