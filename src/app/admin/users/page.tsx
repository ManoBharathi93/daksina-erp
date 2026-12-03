'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  Copy,
  History,
  KeyRound,
  Link2,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  UserCog,
  X,
} from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';

type UserRole = 'owner_admin' | 'hr_manager' | 'payroll_manager' | 'project_manager' | 'supervisor' | 'accountant' | 'employee' | 'customer_client';

interface UserAccount {
  id: string;
  username: string;
  email: string | null;
  fullName: string;
  role: UserRole;
  phone: string | null;
  employeeCode: string | null;
  isActive: boolean;
  mustChangePassword: boolean;
  passwordChangedAt: string | null;
  createdAt: string;
  employeeId: string | null;
  employeeName: string | null;
  customerId: string | null;
  customerName: string | null;
  activeSessionCount: number;
}

interface EmployeeOption { id: string; employeeCode: string; name: string; designation?: string }
interface CustomerOption { id: string; customerCode: string; name: string }
interface AuditEntry { id: string; actorName: string; action: string; entityId: string; reason: string; createdAt: string }

const roles: Array<{ value: UserRole; label: string }> = [
  { value: 'owner_admin', label: 'Owner / Administrator' },
  { value: 'hr_manager', label: 'HR Manager' },
  { value: 'payroll_manager', label: 'Payroll Manager' },
  { value: 'project_manager', label: 'Project Manager' },
  { value: 'supervisor', label: 'Supervisor' },
  { value: 'accountant', label: 'Accountant' },
  { value: 'employee', label: 'Employee' },
  { value: 'customer_client', label: 'Customer / Client' },
];

const roleLabel = (role: UserRole) => roles.find((item) => item.value === role)?.label || role;

const blankForm = {
  username: '', fullName: '', email: '', phone: '', role: 'employee' as UserRole,
  employeeId: '', customerId: '', isActive: true, mustChangePassword: true, reason: '',
};

export default function UserAdministrationPage() {
  const [accounts, setAccounts] = useState<UserAccount[]>([]);
  const [availableEmployees, setAvailableEmployees] = useState<EmployeeOption[]>([]);
  const [availableCustomers, setAvailableCustomers] = useState<CustomerOption[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditEntry[]>([]);
  const [currentUserId, setCurrentUserId] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<UserAccount | null>(null);
  const [form, setForm] = useState(blankForm);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [credentials, setCredentials] = useState<{ username: string; temporaryPassword: string } | null>(null);
  const [credentialsCopied, setCredentialsCopied] = useState(false);
  const [copyError, setCopyError] = useState(false);

  const copyCredentials = async () => {
    if (!credentials) return;
    try {
      await navigator.clipboard.writeText(`${credentials.username}\n${credentials.temporaryPassword}`);
      setCredentialsCopied(true);
      setCopyError(false);
    } catch {
      setCopyError(true);
    }
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch('/api/admin/users', { cache: 'no-store' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Failed to load accounts.');
      setAccounts(data.users || []);
      setAvailableEmployees(data.availableEmployees || []);
      setAvailableCustomers(data.availableCustomers || []);
      setAuditLogs(data.auditLogs || []);
      setCurrentUserId(data.currentUserId || '');
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Failed to load accounts.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadData(); }, [loadData]);

  const summary = useMemo(() => ({
    total: accounts.length,
    active: accounts.filter((account) => account.isActive).length,
    forced: accounts.filter((account) => account.mustChangePassword).length,
    sessions: accounts.reduce((total, account) => total + account.activeSessionCount, 0),
  }), [accounts]);

  const openCreate = () => {
    setEditing(null);
    setForm(blankForm);
    setError(null);
    setModalOpen(true);
  };

  const openEdit = (account: UserAccount) => {
    setEditing(account);
    setForm({
      username: account.username,
      fullName: account.fullName,
      email: account.email || '',
      phone: account.phone || '',
      role: account.role,
      employeeId: account.employeeId || '',
      customerId: account.customerId || '',
      isActive: account.isActive,
      mustChangePassword: account.mustChangePassword,
      reason: '',
    });
    setError(null);
    setModalOpen(true);
  };

  const submitAccount = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const response = await fetch(editing ? `/api/admin/users/${editing.id}` : '/api/admin/users', {
        method: editing ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Account operation failed.');
      if (data.credentials) { setCredentials(data.credentials); setCredentialsCopied(false); setCopyError(false); }
      setMessage(data.message || (editing ? 'Account updated.' : 'Account created.'));
      setModalOpen(false);
      await loadData();
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Account operation failed.');
    } finally {
      setSaving(false);
    }
  };

  const runAccountAction = async (account: UserAccount, action: 'reset-password' | 'revoke-sessions') => {
    const promptText = action === 'reset-password'
      ? `Why are you resetting ${account.username}'s password?`
      : `Why are you revoking ${account.username}'s sessions?`;
    const reason = window.prompt(promptText);
    if (!reason) return;
    setError(null);
    setMessage(null);
    try {
      const response = await fetch(`/api/admin/users/${account.id}/${action}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Operation failed.');
      if (data.credentials) { setCredentials(data.credentials); setCredentialsCopied(false); setCopyError(false); }
      setMessage(data.message || 'Operation completed.');
      await loadData();
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : 'Operation failed.');
    }
  };

  const removeAccount = async (account: UserAccount) => {
    const reason = window.prompt(`Why are you removing ${account.username}'s account?`);
    if (!reason) return;
    if (!window.confirm(`Remove ${account.username} from the account directory? They will be signed out and unable to log in. Employee/customer records and audit history will remain.`)) return;
    setError(null);
    setMessage(null);
    try {
      const response = await fetch(`/api/admin/users/${account.id}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Failed to remove account.');
      setMessage(data.message || 'Account removed.');
      await loadData();
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : 'Failed to remove account.');
    }
  };

  const employeeOptions = editing?.employeeId
    ? [{ id: editing.employeeId, employeeCode: editing.employeeCode || '', name: editing.employeeName || editing.fullName }, ...availableEmployees]
    : availableEmployees;
  const customerOptions = editing?.customerId
    ? [{ id: editing.customerId, customerCode: '', name: editing.customerName || editing.fullName }, ...availableCustomers]
    : availableCustomers;

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-black text-[#424143] md:text-3xl"><UserCog className="h-7 w-7 text-[#BC2229]" /> Users & Roles</h1>
            <p className="mt-1 text-sm text-zinc-500">Create accounts, assign access, link profiles, and control active sessions.</p>
          </div>
          <div className="flex gap-2">
            <button onClick={() => void loadData()} className="inline-flex items-center gap-2 rounded-lg border bg-white px-4 py-2 text-sm font-bold"><RefreshCw className="h-4 w-4" /> Refresh</button>
            <button onClick={openCreate} className="inline-flex items-center gap-2 rounded-lg bg-[#BC2229] px-4 py-2 text-sm font-bold text-white"><Plus className="h-4 w-4" /> Create Account</button>
          </div>
        </div>

        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
          <p className="font-bold">Administrator safety policy</p>
          <p className="mt-1 text-xs">Users cannot choose their own role. The final active owner administrator cannot be demoted, deactivated or removed. Removing an account revokes its sessions and hides it from this directory while preserving linked business records and audit history.</p>
        </div>

        {error && <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-semibold text-red-700">{error}</div>}
        {message && <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-semibold text-emerald-800"><CheckCircle2 className="h-5 w-5" />{message}</div>}

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            ['Total Accounts', summary.total], ['Active Accounts', summary.active],
            ['Password Change Due', summary.forced], ['Active Sessions', summary.sessions],
          ].map(([label, value]) => <div key={label} className="rounded-xl border bg-white p-4 shadow-sm"><p className="text-xs font-bold uppercase tracking-wider text-zinc-500">{label}</p><p className="mt-2 text-2xl font-black text-[#424143]">{value}</p></div>)}
        </div>

        <div className="overflow-hidden rounded-xl border bg-white shadow-sm">
          <div className="border-b bg-[#2A2A2B] px-5 py-4 text-white"><h2 className="font-bold">Account Directory</h2></div>
          {loading ? <div className="flex h-48 items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-[#BC2229]" /></div> : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b bg-zinc-50 text-xs uppercase tracking-wider text-zinc-600"><tr><th className="px-5 py-3">Account</th><th className="px-4 py-3">Role</th><th className="px-4 py-3">Linked profile</th><th className="px-4 py-3">Security</th><th className="px-4 py-3 text-right">Actions</th></tr></thead>
                <tbody className="divide-y">
                  {accounts.map((account) => (
                    <tr key={account.id} className="align-top hover:bg-zinc-50">
                      <td className="px-5 py-4"><p className="font-bold text-zinc-900">{account.fullName}{account.id === currentUserId && <span className="ml-2 rounded bg-blue-100 px-2 py-0.5 text-[10px] text-blue-800">YOU</span>}</p><p className="font-mono text-xs text-zinc-500">{account.username}</p><p className="mt-1 text-xs text-zinc-500">{account.email || 'No email'}</p></td>
                      <td className="px-4 py-4"><span className="rounded-full bg-zinc-100 px-2.5 py-1 text-xs font-bold text-zinc-700">{roleLabel(account.role)}</span></td>
                      <td className="px-4 py-4 text-xs"><div className="flex items-center gap-1.5 font-semibold text-zinc-700"><Link2 className="h-3.5 w-3.5" />{account.employeeName ? `${account.employeeCode} — ${account.employeeName}` : account.customerName || 'Not linked'}</div></td>
                      <td className="px-4 py-4 text-xs"><p className={account.isActive ? 'font-bold text-emerald-700' : 'font-bold text-red-700'}>{account.isActive ? 'Active' : 'Inactive'}</p><p className="mt-1 text-zinc-500">{account.activeSessionCount} active session(s)</p>{account.mustChangePassword && <p className="mt-1 font-semibold text-amber-700">Password change required</p>}</td>
                      <td className="px-4 py-4"><div className="flex justify-end gap-1"><button onClick={() => openEdit(account)} title="Edit account" className="rounded-lg border p-2 hover:bg-zinc-100"><Pencil className="h-4 w-4" /></button>{account.id !== currentUserId && <><button onClick={() => void runAccountAction(account, 'reset-password')} title="Reset password" className="rounded-lg border p-2 hover:bg-amber-50"><KeyRound className="h-4 w-4" /></button><button onClick={() => void runAccountAction(account, 'revoke-sessions')} title="Revoke sessions (sign out only)" className="rounded-lg border p-2 hover:bg-red-50"><Ban className="h-4 w-4" /></button><button onClick={() => void removeAccount(account)} title="Remove account" className="rounded-lg border p-2 text-red-700 hover:bg-red-50"><Trash2 className="h-4 w-4" /></button></>}</div></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="overflow-hidden rounded-xl border bg-white shadow-sm">
          <div className="flex items-center justify-between border-b bg-zinc-900 px-5 py-4 text-white"><h2 className="flex items-center gap-2 font-bold"><History className="h-4 w-4" /> User Administration Audit History</h2><span className="text-xs text-zinc-400">{auditLogs.length} events</span></div>
          <div className="max-h-96 overflow-auto">
            {auditLogs.length === 0 ? <p className="p-8 text-center text-sm text-zinc-500">No user administration events yet.</p> : auditLogs.map((entry) => (
              <div key={entry.id} className="grid gap-1 border-b px-5 py-3 text-xs md:grid-cols-[170px_180px_1fr]">
                <span className="font-mono text-zinc-500">{new Date(entry.createdAt).toLocaleString()}</span>
                <span className="font-bold text-[#BC2229]">{entry.action}</span>
                <span><strong>{entry.actorName}:</strong> {entry.reason}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4">
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between"><div><h2 className="text-xl font-black text-[#424143]">{editing ? 'Edit Account' : 'Create Internal or Customer Account'}</h2><p className="mt-1 text-xs text-zinc-500">Only owner administrators can perform this operation.</p></div><button onClick={() => setModalOpen(false)} className="rounded-lg p-2"><X className="h-5 w-5" /></button></div>
            <form onSubmit={submitAccount} className="mt-6 grid gap-4 sm:grid-cols-2">
              <label className="text-sm font-bold text-zinc-700">Username<input required disabled={Boolean(editing)} value={form.username} onChange={(event) => setForm({ ...form, username: event.target.value })} className="mt-1 w-full rounded-lg border p-2.5 font-normal disabled:bg-zinc-100" /></label>
              <label className="text-sm font-bold text-zinc-700">Full name<input required value={form.fullName} onChange={(event) => setForm({ ...form, fullName: event.target.value })} className="mt-1 w-full rounded-lg border p-2.5 font-normal" /></label>
              <label className="text-sm font-bold text-zinc-700">Email<input type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} className="mt-1 w-full rounded-lg border p-2.5 font-normal" /></label>
              <label className="text-sm font-bold text-zinc-700">Phone<input value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} className="mt-1 w-full rounded-lg border p-2.5 font-normal" /></label>
              <label className="text-sm font-bold text-zinc-700">Role<select value={form.role} onChange={(event) => { const role = event.target.value as UserRole; setForm({ ...form, role, employeeId: role === 'customer_client' ? '' : form.employeeId, customerId: role === 'customer_client' ? form.customerId : '' }); }} className="mt-1 w-full rounded-lg border bg-white p-2.5 font-normal">{roles.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label>
              {form.role === 'customer_client' ? <label className="text-sm font-bold text-zinc-700">Linked customer<select required value={form.customerId} onChange={(event) => setForm({ ...form, customerId: event.target.value })} className="mt-1 w-full rounded-lg border bg-white p-2.5 font-normal"><option value="">Choose customer</option>{customerOptions.map((item) => <option key={item.id} value={item.id}>{item.customerCode ? `${item.customerCode} — ` : ''}{item.name}</option>)}</select></label> : <div className="text-sm font-bold text-zinc-700"><label htmlFor="linked-employee">Linked employee (optional)</label><select id="linked-employee" value={form.employeeId} onChange={(event) => setForm({ ...form, employeeId: event.target.value })} className="mt-1 w-full rounded-lg border bg-white p-2.5 font-normal"><option value="">No employee link</option>{employeeOptions.map((item) => <option key={item.id} value={item.id}>{item.employeeCode} — {item.name}</option>)}</select><p className="mt-1.5 text-xs font-normal leading-5 text-zinc-600">Only employee profiles without an account appear here. Leave this blank if the supervisor or manager has no employee profile. Never link several users to the same person. {availableEmployees.length === 0 && !editing ? 'There are no unlinked employee profiles.' : ''}</p><a href="/employees" target="_blank" rel="noreferrer" className="mt-1 inline-block text-xs font-semibold text-red-700 underline">Open Employees to create a profile ↗</a></div>}
              {editing && <><label className="flex items-center gap-3 rounded-lg border p-3 text-sm font-bold"><input type="checkbox" checked={form.isActive} onChange={(event) => setForm({ ...form, isActive: event.target.checked })} className="h-4 w-4" /> Account active</label><label className="flex items-center gap-3 rounded-lg border p-3 text-sm font-bold"><input type="checkbox" checked={form.mustChangePassword} onChange={(event) => setForm({ ...form, mustChangePassword: event.target.checked })} className="h-4 w-4" /> Force password change</label><label className="sm:col-span-2 text-sm font-bold text-zinc-700">Audit reason<textarea required minLength={5} maxLength={500} value={form.reason} onChange={(event) => setForm({ ...form, reason: event.target.value })} className="mt-1 min-h-20 w-full rounded-lg border p-2.5 font-normal" placeholder="Explain why this account is changing" /></label></>}
              {!editing && <div className="sm:col-span-2 rounded-lg bg-blue-50 p-3 text-xs text-blue-900"><ShieldCheck className="mr-1 inline h-4 w-4" />A one-time temporary password will be generated. The new user must change it at first sign-in.</div>}
              <div className="sm:col-span-2 flex justify-end gap-2 border-t pt-4"><button type="button" onClick={() => setModalOpen(false)} className="rounded-lg border px-4 py-2 font-bold">Cancel</button><button disabled={saving} className="inline-flex items-center gap-2 rounded-lg bg-[#BC2229] px-4 py-2 font-bold text-white disabled:opacity-50">{saving && <Loader2 className="h-4 w-4 animate-spin" />}{editing ? 'Save Changes' : 'Create Account'}</button></div>
            </form>
          </div>
        </div>
      )}
      {credentials && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/70 p-4">
          <div role="dialog" aria-modal="true" aria-labelledby="one-time-credentials-title" className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
            <div className="mb-5 flex items-start gap-3">
              <div className="rounded-xl bg-emerald-50 p-2 text-emerald-700"><KeyRound className="h-5 w-5" /></div>
              <div>
                <h2 id="one-time-credentials-title" className="text-xl font-black text-zinc-900">Copy the temporary password</h2>
                <p className="mt-1 text-sm text-zinc-600">This password is shown only now. Give it privately to the user.</p>
              </div>
            </div>
            <dl className="space-y-3 rounded-xl border bg-zinc-50 p-4">
              <div><dt className="text-xs font-bold uppercase tracking-wide text-zinc-500">Username</dt><dd className="mt-1 select-all break-all font-mono text-sm font-semibold text-zinc-900">{credentials.username}</dd></div>
              <div><dt className="text-xs font-bold uppercase tracking-wide text-zinc-500">Temporary password</dt><dd className="mt-1 select-all break-all font-mono text-base font-bold text-zinc-900">{credentials.temporaryPassword}</dd></div>
            </dl>
            <p className="mt-3 text-xs text-zinc-600">The user signs in at the portal login page and must change this password before continuing.</p>
            {copyError && <p role="alert" className="mt-3 text-xs font-semibold text-red-700">Clipboard access was unavailable. Select and copy the details above manually.</p>}
            <div className="mt-6 flex flex-wrap justify-end gap-2">
              <button type="button" onClick={() => setCredentials(null)} className="rounded-lg border px-4 py-2 text-sm font-semibold text-zinc-700">I saved these details</button>
              <button type="button" autoFocus onClick={() => void copyCredentials()} className="inline-flex items-center gap-2 rounded-lg bg-[#BC2229] px-4 py-2 text-sm font-bold text-white"><Copy className="h-4 w-4" />{credentialsCopied ? 'Copied' : 'Copy username and password'}</button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
