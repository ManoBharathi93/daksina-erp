'use client';

import { useCallback, useEffect, useState } from 'react';
import { AppShell } from '@/components/layout/AppShell';

type Flags = { read: boolean; create: boolean; update: boolean };
type Row = Flags & { role: string; module: string };
type Module = { id: string; label: string; description: string };
const roleNames: Record<string, string> = {
  hr_manager: 'HR manager', payroll_manager: 'Payroll manager', project_manager: 'Project manager',
  supervisor: 'Supervisor', accountant: 'Accountant',
};

export default function RolePermissionsPage() {
  const [roles, setRoles] = useState<string[]>([]);
  const [modules, setModules] = useState<Module[]>([]);
  const [rows, setRows] = useState<Row[]>([]);
  const [role, setRole] = useState('project_manager');
  const [saving, setSaving] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [reason, setReason] = useState('');

  const load = useCallback(async () => {
    const response = await fetch('/api/admin/role-permissions', { cache: 'no-store' });
    const data = await response.json();
    if (!response.ok) { setMessage(data.error || 'Unable to load role permissions.'); return; }
    setRoles(data.roles); setModules(data.modules); setRows(data.permissions);
  }, []);
  useEffect(() => { void load(); }, [load]);

  const save = async (row: Row, flags: Flags) => {
    if (reason.trim().length < 5) { setMessage('Enter a reason of at least 5 characters before changing access.'); return; }
    setSaving(row.module); setMessage('');
    try {
      const response = await fetch('/api/admin/role-permissions', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: row.role, module: row.module, ...flags, reason }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not save permission.');
      setRows(current => current.map(item => item.role === row.role && item.module === row.module ? { ...item, ...flags } : item));
      setMessage(`${roleNames[row.role]}: ${row.module.replace('_', ' ')} access saved. Changes apply to the next request.`);
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Could not save permission.'); }
    finally { setSaving(null); }
  };
  const toggle = (row: Row, key: keyof Flags) => {
    const flags: Flags = { read: row.read, create: row.create, update: row.update };
    flags[key] = !flags[key];
    void save(row, flags);
  };

  return <AppShell><div className="mx-auto max-w-5xl space-y-6 p-5 lg:p-8">
    <div><p className="text-xs font-bold uppercase tracking-widest text-red-700">Administration</p><h1 className="mt-2 text-3xl font-bold text-zinc-900">Role permissions</h1><p className="mt-2 text-sm text-zinc-600">Choose which internal roles may read, create, and update operational records. Administrators always retain full access.</p></div>
    <div className="rounded-xl border bg-white p-5 shadow-sm"><div className="grid gap-4 sm:grid-cols-2">
      <label className="text-sm font-semibold">Role<select className="mt-2 w-full rounded-lg border bg-white p-3" value={role} onChange={event => setRole(event.target.value)}>{roles.map(item => <option key={item} value={item}>{roleNames[item] || item}</option>)}</select></label>
      <label className="text-sm font-semibold">Reason for permission changes<input className="mt-2 w-full rounded-lg border p-3 font-normal" value={reason} onChange={event => setReason(event.target.value)} minLength={5} maxLength={500} placeholder="For example: Assigned to site reporting" /></label>
    </div><p className="mt-4 text-xs text-zinc-500">Create means a new entry. Update means editing or reviewing an existing entry. Delete access remains administrator only. To make a project available to a manager, open that project and assign the manager there; these role permissions alone do not assign projects.</p></div>
    {message && <p role="status" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-zinc-800">{message}</p>}
    <div className="overflow-hidden rounded-xl border bg-white shadow-sm"><div className="grid grid-cols-[minmax(0,1fr)_repeat(3,85px)] gap-2 border-b bg-zinc-50 px-5 py-3 text-xs font-bold uppercase tracking-wide text-zinc-600"><span>Function</span><span>Read</span><span>Create</span><span>Update</span></div>
      {modules.map(module => { const row = rows.find(item => item.role === role && item.module === module.id); return <div key={module.id} className="grid grid-cols-[minmax(0,1fr)_repeat(3,85px)] items-center gap-2 border-b px-5 py-4 last:border-0"><div><strong className="text-sm">{module.label}</strong><p className="mt-1 text-xs text-zinc-500">{module.description}</p></div>{(['read', 'create', 'update'] as const).map(key => <label key={key} className="flex justify-center"><span className="sr-only">{key} {module.label}</span><input type="checkbox" className="h-5 w-5 accent-red-700" checked={row?.[key] || false} disabled={!row || saving === module.id} onChange={() => row && toggle(row, key)} /></label>)}</div>; })}
    </div>
    <p className="text-xs text-zinc-500">Employee and customer accounts keep their restricted self-service access. These settings never grant access to another customer’s records.</p>
  </div></AppShell>;
}
