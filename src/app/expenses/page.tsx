"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/layout/AppShell";
import { PageHeading } from "@/components/workspace/WorkspaceUI";
import { istToday, presetRange, type PeriodPreset } from "@/services/dashboard-period";

type Project = { id: string; name: string; code: string; site: string };
type Expense = { id: string; projectId: string; projectName: string; projectCode: string; site: string; expenseDate: string; category: string; vendorName: string; invoiceReference: string | null; description: string; taxableAmount: string; taxAmount: string; totalAmount: string; status: string; receiptStorageKey: string | null };
type Form = { projectId: string; expenseDate: string; category: string; vendorName: string; invoiceReference: string; description: string; taxableAmount: string; taxAmount: string; status: "approved" | "pending_approval" | "rejected"; reason: string };
const blank = (): Form => ({ projectId: "", expenseDate: istToday(), category: "", vendorName: "", invoiceReference: "", description: "", taxableAmount: "", taxAmount: "0", status: "approved", reason: "" });
const rupees = (v: string | number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(Number(v));

export default function ExpensesPage() {
  const [preset, setPreset] = useState<PeriodPreset>("today");
  const [range, setRange] = useState(presetRange("today"));
  const [projects, setProjects] = useState<Project[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [selectedProject, setSelectedProject] = useState("");
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [form, setForm] = useState<Form>(blank);
  const [billFile, setBillFile] = useState<File | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [limit, setLimit] = useState(500);
  const [access, setAccess] = useState({ read: false, create: false, update: false });
  const [canApprove, setCanApprove] = useState(false);
  async function load() {
    if (!range.from || !range.to || range.from > range.to) return;
    setBusy(true); setError("");
    try {
      const response = await fetch(`/api/admin/expenses?from=${range.from}&to=${range.to}`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not load expenses.");
      setProjects(data.projects); setExpenses(data.expenses); setLimit(data.limit); setAccess(data.access); setCanApprove(data.canApprove);
    } catch (e) { setError(e instanceof Error ? e.message : "Could not load expenses."); }
    finally { setBusy(false); }
  }
  useEffect(() => { void load(); }, [range.from, range.to]);
  function pick(value: Exclude<PeriodPreset, "custom">) { setPreset(value); setRange(presetRange(value)); }
  function start(expense?: Expense) {
    setEditing(expense?.id || null);
    setBillFile(null);
    setForm(expense ? { projectId: expense.projectId, expenseDate: expense.expenseDate, category: expense.category, vendorName: expense.vendorName, invoiceReference: expense.invoiceReference || "", description: expense.description, taxableAmount: expense.taxableAmount, taxAmount: expense.taxAmount, status: expense.status as Form["status"], reason: "" } : blank());
    setError(""); setOpen(true);
  }
  async function save(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      if (editing && form.reason.trim().length < 5) throw new Error("Explain the correction in at least 5 characters.");
      const payload = new FormData();
      payload.set('expense', JSON.stringify(form));
      if (billFile) payload.set('bill', billFile);
      const response = await fetch(editing ? `/api/admin/expenses/${editing}` : `/api/projects/${form.projectId}/expense`, editing ? { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form) } : { method: 'POST', body: payload });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not save expense.");
      if (editing && billFile) {
        const replacement = new FormData(); replacement.set('bill', billFile); replacement.set('reason', form.reason);
        const billResponse = await fetch(`/api/admin/expenses/${editing}/bill`, { method: 'PUT', body: replacement });
        const billResult = await billResponse.json();
        if (!billResponse.ok) throw new Error(`Expense saved, but bill photo failed: ${billResult.error || 'Upload failed.'}`);
      }
      setOpen(false); await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Could not save expense."); }
    finally { setBusy(false); }
  }
  const shown = expenses.filter(e => (!selectedProject || e.projectId === selectedProject) && `${e.projectName} ${e.projectCode} ${e.site} ${e.category} ${e.vendorName} ${e.description}`.toLowerCase().includes(search.toLowerCase()));
  const approved = shown.filter(e => e.status === "approved");
  const total = approved.reduce((sum, e) => sum + Number(e.totalAmount), 0);
  return <AppShell><div className="space-y-6"><PageHeading eyebrow="Finance" title="Daily expenses" description="Review and correct project spending across all sites. Only approved entries count toward the total." actions={access.create ? <button className="workspace-button primary" onClick={() => start()}>+ Add expense</button> : undefined} />
    {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    <div className="workspace-panel flex flex-wrap items-end gap-3 p-4"><div className="flex flex-wrap gap-2">{(["today", "week", "month"] as const).map(p => <button key={p} className={`workspace-button ${preset === p ? "primary" : ""}`} onClick={() => pick(p)}>{p === "today" ? "Today" : p === "week" ? "This week" : "This month"}</button>)}<button className={`workspace-button ${preset === "custom" ? "primary" : ""}`} onClick={() => setPreset("custom")}>Custom</button></div>{preset === "custom" && <div className="flex gap-2"><label className="text-xs">From<input type="date" className="mt-1 block rounded-lg border p-2" value={range.from} onChange={e => setRange(r => ({ ...r, from: e.target.value }))} /></label><label className="text-xs">To<input type="date" max={istToday()} className="mt-1 block rounded-lg border p-2" value={range.to} onChange={e => setRange(r => ({ ...r, to: e.target.value }))} /></label></div>}<select aria-label="Filter by project" className="rounded-lg border p-2 text-sm" value={selectedProject} onChange={e => setSelectedProject(e.target.value)}><option value="">All projects</option>{projects.map(p => <option key={p.id} value={p.id}>{p.code} · {p.name} · {p.site}</option>)}</select><input aria-label="Search expenses" placeholder="Search expenses" className="min-w-44 flex-1 rounded-lg border p-2 text-sm" value={search} onChange={e => setSearch(e.target.value)} /></div>
    <div className="workspace-panel p-4"><p className="text-xs text-zinc-500">{range.from} to {range.to} · {approved.length} approved of {shown.length} entries</p><p className="mt-1 text-2xl font-bold">{rupees(total)}</p>{expenses.length >= limit && <p className="mt-2 text-xs text-amber-700">Showing the latest {limit} entries. Choose a shorter date range to see older entries.</p>}</div>
    <section className="workspace-panel overflow-x-auto"><table className="workspace-table"><thead><tr><th>Date</th><th>Project / site</th><th>Category and details</th><th>Bill photo</th><th>Status</th><th className="text-right">Amount</th><th>Action</th></tr></thead><tbody>{shown.map(e => <tr key={e.id}><td>{e.expenseDate}</td><td><Link href={`/projects/${e.projectId}`} className="font-semibold hover:text-red-700">{e.projectCode} · {e.projectName}</Link><p className="text-xs text-zinc-500">{e.site}</p></td><td><strong>{e.category}</strong><p className="text-xs text-zinc-500">{e.description} · {e.vendorName}</p></td><td>{e.receiptStorageKey ? <a href={`/api/admin/expenses/${e.id}/bill`} target="_blank" rel="noopener noreferrer" className="font-semibold text-red-700 underline">View bill</a> : '—'}</td><td><span className={`workspace-badge ${e.status === "approved" ? "good" : "warn"}`}>{e.status.replaceAll("_", " ")}</span></td><td className="numeric">{rupees(e.totalAmount)}</td><td>{access.update ? <button className="workspace-button" onClick={() => start(e)}>Edit</button> : "—"}</td></tr>)}{shown.length === 0 && <tr><td colSpan={7} className="workspace-empty">No expenses match this period and filter.</td></tr>}</tbody></table></section>
    {open && <div className="fixed inset-0 z-[90] overflow-y-auto bg-black/60 p-4"><div className="mx-auto my-6 w-full max-w-2xl rounded-2xl bg-white p-6 shadow-xl"><div className="flex items-center justify-between"><h2 className="text-xl font-bold">{editing ? "View / correct expense" : "Add daily expense"}</h2><button className="workspace-button" onClick={() => setOpen(false)}>Close</button></div><p className="mt-1 text-xs text-zinc-500">{editing ? "Changes are recorded in Audit history." : "Record a cost against the correct project and date."}</p><form onSubmit={save} className="mt-5 grid gap-4 sm:grid-cols-2"><label className="text-sm font-semibold">Project *<select required className="mt-1 w-full rounded-lg border p-2" value={form.projectId} onChange={e => setForm(f => ({ ...f, projectId: e.target.value }))}><option value="">Choose project</option>{projects.map(p => <option key={p.id} value={p.id}>{p.code} · {p.name} · {p.site}</option>)}</select></label><label className="text-sm font-semibold">Date *<input required type="date" className="mt-1 w-full rounded-lg border p-2" value={form.expenseDate} onChange={e => setForm(f => ({ ...f, expenseDate: e.target.value }))} /></label>{(["category", "vendorName", "invoiceReference", "taxableAmount", "taxAmount"] as const).map(key => <label key={key} className="text-sm font-semibold">{{ category: "Category *", vendorName: "Vendor", invoiceReference: "Invoice reference", taxableAmount: "Amount before tax *", taxAmount: "Tax" }[key]}<input required={key === "category" || key === "taxableAmount"} type={key === "taxableAmount" || key === "taxAmount" ? "number" : "text"} min={key === "taxableAmount" || key === "taxAmount" ? 0 : undefined} step={key === "taxableAmount" || key === "taxAmount" ? "0.01" : undefined} className="mt-1 w-full rounded-lg border p-2" value={form[key]} onChange={e => setForm(f => ({ ...f, [key]: e.target.value }))} /></label>)}{canApprove && <label className="text-sm font-semibold">Status<select className="mt-1 w-full rounded-lg border p-2" value={form.status} onChange={e => setForm(f => ({ ...f, status: e.target.value as Form["status"] }))}><option value="approved">Approved</option><option value="pending_approval">Pending approval</option><option value="rejected">Rejected</option></select></label>}<label className="text-sm font-semibold sm:col-span-2">Description *<textarea required className="mt-1 w-full rounded-lg border p-2" value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} /></label><label className="text-sm font-semibold sm:col-span-2">Bill photo {editing ? "(replace existing)" : "(optional)"}<input type="file" accept="image/jpeg,image/png,image/webp" className="mt-1 block w-full rounded-lg border p-2 text-sm" onChange={e => setBillFile(e.target.files?.[0] || null)} /></label>{editing && <label className="text-sm font-semibold sm:col-span-2">Reason for correction *<textarea required minLength={5} maxLength={500} className="mt-1 w-full rounded-lg border p-2" value={form.reason} onChange={e => setForm(f => ({ ...f, reason: e.target.value }))} /></label>}<div className="flex items-center justify-between sm:col-span-2"><span className="text-sm">Total: <strong>{rupees(Number(form.taxableAmount || 0) + Number(form.taxAmount || 0))}</strong></span><button disabled={busy} className="workspace-button primary">{busy ? "Saving…" : editing ? "Save correction" : "Record expense"}</button></div></form></div></div>}
  </div></AppShell>;
}
