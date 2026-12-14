'use client';

import { useEffect, useState } from 'react';

type StaffResponse = {
  assignments: Array<{ id: string; role: 'supervisor' | 'safety_officer'; name: string }>;
  supervisors: Array<{ id: string; fullName: string; username: string }>;
  safetyOfficers: Array<{ id: string; name: string; employeeCode: string; designation: string }>;
};

export function ProjectStaffPanel({ projectId }: { projectId: string }) {
  const [data, setData] = useState<StaffResponse | null>(null);
  const [role, setRole] = useState<'supervisor' | 'safety_officer'>('supervisor');
  const [staffId, setStaffId] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function load() {
    const response = await fetch(`/api/projects/${projectId}/staff`);
    const body = await response.json();
    if (!response.ok) throw new Error(body.error || 'Could not load project staff.');
    setData(body);
  }
  useEffect(() => { void load().catch(error => setError(error.message)); }, [projectId]);
  async function change(method: 'POST' | 'DELETE', assignmentId?: string) {
    setBusy(true); setError('');
    try {
      const response = await fetch(`/api/projects/${projectId}/staff`, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(method === 'POST' ? { role, staffId } : { assignmentId }) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || 'Could not save project staff.');
      setStaffId(''); await load();
    } catch (error) { setError(error instanceof Error ? error.message : 'Could not save project staff.'); }
    finally { setBusy(false); }
  }
  return <section className="rounded-xl border border-zinc-200 bg-white p-6 shadow-sm">
    <h2 className="font-black text-[#424143]">Project team</h2>
    <p className="mt-1 text-sm text-zinc-600">Add multiple supervisors and assign a safety officer to this project. Create accounts in Users & access first.</p>
    <div className="mt-4 flex flex-wrap items-end gap-2">
      <label className="text-sm">Assignment<select className="mt-1 block rounded-lg border p-2" value={role} onChange={event => { setRole(event.target.value as typeof role); setStaffId(''); }}><option value="supervisor">Supervisor</option><option value="safety_officer">Safety officer</option></select></label>
      <label className="min-w-56 flex-1 text-sm">Person<select className="mt-1 block w-full rounded-lg border p-2" value={staffId} onChange={event => setStaffId(event.target.value)}><option value="">Choose person</option>{role === 'supervisor' ? data?.supervisors.map(person => <option key={person.id} value={person.id}>{person.fullName} ({person.username})</option>) : data?.safetyOfficers.map(person => <option key={person.id} value={person.id}>{person.name} · {person.employeeCode} · {person.designation}</option>)}</select></label>
      <button type="button" disabled={!staffId || busy} onClick={() => void change('POST')} className="rounded-lg bg-[#BC2229] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">+ Add {role === 'supervisor' ? 'Supervisor' : 'Safety Officer'}</button>
    </div>
    {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
    <ul className="mt-4 divide-y text-sm">{data?.assignments.map(person => <li key={person.id} className="flex items-center justify-between gap-3 py-2"><span>{person.name} · {person.role === 'supervisor' ? 'Supervisor' : 'Safety officer'}</span><button type="button" disabled={busy} onClick={() => void change('DELETE', person.id)} className="text-red-700 underline disabled:opacity-50">Remove</button></li>)}</ul>
    {data && !data.assignments.length && <p className="mt-3 text-sm text-zinc-500">No supervisors or safety officers assigned yet.</p>}
  </section>;
}
