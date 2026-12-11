'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { AppShell } from '@/components/layout/AppShell';
import { PageHeading } from '@/components/workspace/WorkspaceUI';
import { istToday } from '@/services/dashboard-period';

type Project = { id: string; code: string; name: string; site: string };
type Employee = { id: string; employeeCode: string; name: string; assignedSite: string; assignedProjectId: string | null };
type Task = { id: string; projectId: string; employeeId: string; title: string; description: string; plannedDate: string; status: 'planned' | 'in_progress' | 'done'; completionNote: string; hasPhoto: boolean; projectCode: string; projectName: string; site: string; employeeCode: string; employeeName: string };
const labels = { planned: 'Planned', in_progress: 'In progress', done: 'Done' };
export default function ProjectTasksPage() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [role, setRole] = useState('');
  const [access, setAccess] = useState({ read: false, create: false, update: false });
  const [projectId, setProjectId] = useState('');
  const [date, setDate] = useState(istToday());
  const [form, setForm] = useState({ projectId: '', employeeId: '', plannedDate: istToday(), title: '', description: '' });
  const [editing, setEditing] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [editTitle, setEditTitle] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editEmployeeId, setEditEmployeeId] = useState('');
  const [editDate, setEditDate] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  async function load() {
    const query = new URLSearchParams();
    if (date) query.set('date', date);
    if (projectId) query.set('projectId', projectId);
    const response = await fetch(`/api/project-tasks?${query}`);
    const data = await response.json();
    if (!response.ok) { setMessage(data.error || 'Could not load tasks.'); return; }
    setProjects(data.projects); setEmployees(data.employees); setTasks(data.tasks); setRole(data.role); setAccess(data.access);
  }
  useEffect(() => { void load(); }, [date, projectId]);
  async function create(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setMessage('');
    try {
      const response = await fetch('/api/project-tasks', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not create task.');
      setForm({ projectId: form.projectId, employeeId: '', plannedDate: form.plannedDate, title: '', description: '' });
      await load(); setMessage('Task planned.');
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Could not create task.'); }
    finally { setBusy(false); }
  }
  async function update(id: string, values: Record<string, string>) {
    setBusy(true); setMessage('');
    try {
      const response = await fetch(`/api/project-tasks/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(values) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not update task.');
      await load(); setEditing(null); setNote('');
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Could not update task.'); }
    finally { setBusy(false); }
  }
  async function upload(id: string, file: File | null) {
    if (!file) return; setBusy(true); setMessage('');
    try {
      const body = new FormData(); body.set('photo', file);
      const response = await fetch(`/api/project-tasks/${id}/photo`, { method: 'POST', body });
      const data = await response.json(); if (!response.ok) throw new Error(data.error || 'Could not save photo.');
      await load(); setMessage('Completion photo saved.');
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Could not save photo.'); }
    finally { setBusy(false); }
  }
  async function remove(task: Task) {
    if (!window.confirm(`Delete task “${task.title}”? This cannot be undone.`)) return;
    setBusy(true); setMessage('');
    try {
      const response = await fetch(`/api/project-tasks/${task.id}`, { method: 'DELETE' });
      const data = await response.json(); if (!response.ok) throw new Error(data.error || 'Could not delete task.');
      await load(); setMessage('Task deleted.');
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Could not delete task.'); }
    finally { setBusy(false); }
  }
  const assignable = employees.filter(employee => !form.projectId || !employee.assignedProjectId || employee.assignedProjectId === form.projectId);
  return <AppShell><div className="space-y-6">
    <PageHeading eyebrow="Projects & sites" title="Daily work tasks" description="Plan work for employees, update progress and attach completion photos. Employees do not need portal accounts." actions={<Link href="/daily-reports" className="workspace-button">Open daily reports →</Link>} />
    {message && <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm">{message}</p>}
    {access.create && <form onSubmit={create} className="workspace-panel space-y-4 p-5">
      <h2 className="font-semibold">Plan a task</h2>
      <div className="grid gap-3 md:grid-cols-3">
        <label className="text-sm">Project / site<select required className="mt-1 w-full rounded-lg border p-2.5" value={form.projectId} onChange={event => setForm({ ...form, projectId: event.target.value, employeeId: '' })}><option value="">Choose project</option>{projects.map(p => <option key={p.id} value={p.id}>{p.code} · {p.name} · {p.site}</option>)}</select></label>
        <label className="text-sm">Employee<select required className="mt-1 w-full rounded-lg border p-2.5" value={form.employeeId} onChange={event => setForm({ ...form, employeeId: event.target.value })}><option value="">Choose employee</option>{assignable.map(e => <option key={e.id} value={e.id}>{e.employeeCode} · {e.name} · {e.assignedSite}</option>)}</select></label>
        <label className="text-sm">Planned date<input required type="date" className="mt-1 w-full rounded-lg border p-2.5" value={form.plannedDate} onChange={event => setForm({ ...form, plannedDate: event.target.value })} /></label>
        <label className="text-sm md:col-span-2">Work to do<input required minLength={3} maxLength={160} className="mt-1 w-full rounded-lg border p-2.5" placeholder="e.g. Fit pipe supports in bay 2" value={form.title} onChange={event => setForm({ ...form, title: event.target.value })} /></label>
        <label className="text-sm">Details (optional)<input maxLength={2000} className="mt-1 w-full rounded-lg border p-2.5" value={form.description} onChange={event => setForm({ ...form, description: event.target.value })} /></label>
      </div><button disabled={busy} className="workspace-button primary">Add task</button>
    </form>}
    <div className="workspace-panel p-5"><div className="flex flex-wrap items-end gap-4"><label className="text-sm">Task date<input type="date" className="mt-1 block rounded-lg border p-2.5" value={date} onChange={event => setDate(event.target.value)} /></label><label className="text-sm">Project<select className="mt-1 block rounded-lg border p-2.5" value={projectId} onChange={event => setProjectId(event.target.value)}><option value="">All available projects</option>{projects.map(p => <option key={p.id} value={p.id}>{p.code} · {p.name}</option>)}</select></label><button className="workspace-button" onClick={() => void load()}>Refresh</button></div></div>
    <div className="grid gap-4 xl:grid-cols-3">{(['planned', 'in_progress', 'done'] as const).map(status => <section key={status} className="workspace-panel min-h-48 p-4"><h2 className="mb-4 font-semibold">{labels[status]} <span className="text-sm text-zinc-500">({tasks.filter(t => t.status === status).length})</span></h2><div className="space-y-3">{tasks.filter(t => t.status === status).map(task => <article key={task.id} className="rounded-xl border bg-white p-4 text-sm"><p className="text-xs font-semibold text-red-700">{task.projectCode} · {task.site} · {task.plannedDate}</p><h3 className="mt-2 font-semibold">{task.title}</h3><p className="mt-1 text-zinc-600">{task.employeeCode} · {task.employeeName}</p>{task.description && <p className="mt-2 text-zinc-600">{task.description}</p>}{task.completionNote && <p className="mt-2 text-zinc-700">Completed: {task.completionNote}</p>}{access.update && <div className="mt-3 flex flex-wrap gap-2">{status !== 'planned' && <button disabled={busy} className="workspace-button" onClick={() => void update(task.id, { status: 'planned' })}>Planned</button>}{status !== 'in_progress' && <button disabled={busy} className="workspace-button" onClick={() => void update(task.id, { status: 'in_progress' })}>In progress</button>}{status !== 'done' && <button disabled={busy} className="workspace-button" onClick={() => void update(task.id, { status: 'done' })}>Done</button>}<button className="workspace-button" onClick={() => { setEditing(editing === task.id ? null : task.id); setNote(task.completionNote); setEditTitle(task.title); setEditDescription(task.description); setEditEmployeeId(task.employeeId); setEditDate(task.plannedDate); }}>Edit</button>{role === 'owner_admin' && <button disabled={busy} className="workspace-button" onClick={() => void remove(task)}>Delete</button>}</div>}{access.update && editing === task.id && <form className="mt-3 space-y-2" onSubmit={event => { event.preventDefault(); void update(task.id, { title: editTitle, description: editDescription, employeeId: editEmployeeId, plannedDate: editDate, completionNote: note }); }}><label className="block">Task title<input required minLength={3} maxLength={160} className="mt-1 w-full rounded-lg border p-2" value={editTitle} onChange={event => setEditTitle(event.target.value)} /></label><label className="block">Details<textarea className="mt-1 w-full rounded-lg border p-2" maxLength={2000} value={editDescription} onChange={event => setEditDescription(event.target.value)} /></label><label className="block">Employee<select className="mt-1 w-full rounded-lg border p-2" value={editEmployeeId} onChange={event => setEditEmployeeId(event.target.value)}>{employees.filter(e => !e.assignedProjectId || e.assignedProjectId === task.projectId).map(e => <option key={e.id} value={e.id}>{e.employeeCode} · {e.name}</option>)}</select></label><label className="block">Planned date<input required type="date" className="mt-1 w-full rounded-lg border p-2" value={editDate} onChange={event => setEditDate(event.target.value)} /></label><label className="block">Completion note<textarea className="mt-1 w-full rounded-lg border p-2" maxLength={2000} value={note} onChange={event => setNote(event.target.value)} /></label><button disabled={busy} className="workspace-button primary">Save changes</button></form>}{access.update && status === 'done' && <div className="mt-3 flex flex-wrap items-center gap-2"><label className="workspace-button cursor-pointer">{task.hasPhoto ? 'Replace photo' : 'Add completion photo'}<input className="sr-only" type="file" accept="image/jpeg,image/png,image/webp" onChange={event => { void upload(task.id, event.target.files?.[0] ?? null); event.target.value = ''; }} /></label>{task.hasPhoto && <a className="workspace-button" href={`/api/project-tasks/${task.id}/photo`} target="_blank" rel="noreferrer">View photo ↗</a>}</div>}</article>)}{!tasks.some(t => t.status === status) && <p className="text-sm text-zinc-500">No tasks here for this date.</p>}</div></section>)}</div>
  </div></AppShell>;
}
