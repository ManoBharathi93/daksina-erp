'use client';
import { useCallback, useEffect, useState } from 'react';
import { AppShell } from '@/components/layout/AppShell';
import { enquiryStatuses } from '@/services/enquiry-validation';

type Enquiry = { id: string; name: string; company: string; email: string; service: string; message: string; status: string; createdAt: string };
type History = { id: string; actorName: string; status: string; note: string; createdAt: string };
const label = (value: string) => value.charAt(0).toUpperCase() + value.slice(1);
const date = (value: string) => new Date(value).toLocaleString('en-IN');
const control = 'rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm';

export default function EnquiriesPage() {
  const [items, setItems] = useState<Enquiry[]>([]);
  const [total, setTotal] = useState(0);
  const [newCount, setNewCount] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('');
  const [selected, setSelected] = useState<Enquiry | null>(null);
  const [history, setHistory] = useState<History[]>([]);
  const [status, setStatus] = useState('new');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [opening, setOpening] = useState(false);
  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true); setError('');
    try {
      const response = await fetch(`/api/admin/enquiries?${new URLSearchParams({ page: String(page), search, status: filter })}`, { signal });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not load enquiries.');
      setItems(data.items); setTotal(data.total); setNewCount(data.newCount);
    } catch (e) { if (!(e instanceof Error && e.name === 'AbortError')) setError(e instanceof Error ? e.message : 'Could not load enquiries.'); }
    finally { if (!signal?.aborted) setLoading(false); }
  }, [page, search, filter]);
  useEffect(() => { const controller = new AbortController(); void load(controller.signal); return () => controller.abort(); }, [load]);
  async function open(id: string) {
    setOpening(true); setError(''); setNotice('');
    try {
      const response = await fetch(`/api/admin/enquiries/${id}`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not open enquiry.');
      setSelected(data.item); setHistory(data.history); setStatus(data.item.status); setNote('');
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not open enquiry.'); }
    finally { setOpening(false); }
  }
  async function save(event: React.FormEvent) {
    event.preventDefault(); if (!selected) return;
    setSaving(true); setError(''); setNotice('');
    try {
      const response = await fetch(`/api/admin/enquiries/${selected.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status, note }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not save changes.');
      await open(selected.id); await load(); setNotice('Follow-up saved.');
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not save changes.'); }
    finally { setSaving(false); }
  }
  return <AppShell><main className="mx-auto max-w-7xl space-y-6 p-4 md:p-8">
    <header><h1 className="text-3xl font-bold">Website Enquiries</h1><p className="mt-2 text-gray-600">Requests from your company website. Read the brief, contact the visitor, and record your follow-up here.</p><p className="mt-3 font-semibold">{newCount} new enquiries awaiting follow-up</p></header>
    {error && <p role="alert" className="rounded-lg bg-red-50 p-4 text-red-800">{error}</p>}{notice && <p role="status" className="rounded-lg bg-green-50 p-4 text-green-800">{notice}</p>}
    <div className="flex flex-wrap gap-3"><label>Search <input className={control} value={search} placeholder="Name, company or email" onChange={e => { setSearch(e.target.value); setPage(1); }} /></label><label>Status <select className={control} value={filter} onChange={e => { setFilter(e.target.value); setPage(1); }}><option value="">All statuses</option>{enquiryStatuses.map(s => <option key={s} value={s}>{label(s)}</option>)}</select></label><button className={control} onClick={() => void load()} disabled={loading}>Refresh</button></div>
    <div className="grid gap-6 lg:grid-cols-2"><section aria-label="Enquiry list" className="space-y-3">{loading ? <p role="status">Loading enquiries…</p> : items.length === 0 ? <p className="rounded-xl border bg-white p-6">No enquiries found. New website submissions will appear here.</p> : items.map(item => <button key={item.id} disabled={opening || saving} onClick={() => void open(item.id)} className={`w-full rounded-xl border bg-white p-5 text-left ${selected?.id === item.id ? 'border-red-700 ring-1 ring-red-700' : 'border-gray-200'}`}><div className="flex justify-between gap-3"><strong>{item.company}</strong><span className="rounded-full bg-gray-100 px-3 py-1 text-xs">{label(item.status)}</span></div><p className="mt-1">{item.name}</p><p className="text-sm text-gray-600">{item.service}</p><p className="mt-2 text-xs text-gray-500">{date(item.createdAt)}</p></button>)}<div className="flex items-center justify-between"><button className={control} disabled={page === 1 || loading} onClick={() => setPage(page - 1)}>Previous</button><span className="text-sm">Page {page} · {total} enquiries</span><button className={control} disabled={page * 25 >= total || loading} onClick={() => setPage(page + 1)}>Next</button></div></section>
    <section aria-label="Enquiry details" className="min-w-0 rounded-xl border bg-white p-6">{selected ? <><h2 className="text-xl font-bold">{selected.company}</h2><p>{selected.name}</p><a className="break-all text-red-700 underline" href={`mailto:${selected.email}`}>{selected.email}</a><p className="mt-4 font-semibold">{selected.service}</p><p className="mt-2 whitespace-pre-wrap break-words">{selected.message}</p><p className="mt-3 text-xs text-gray-500">Received {date(selected.createdAt)} · Reference {selected.id}</p><p className="mt-3 text-sm text-gray-600">Use the email link to reply from your email app. Notes below are internal and are not sent to the visitor.</p><form onSubmit={save} className="mt-6 space-y-4 border-t pt-4"><label className="block">Follow-up status<select className={`${control} mt-1 block w-full`} value={status} onChange={e => setStatus(e.target.value)}>{enquiryStatuses.map(s => <option key={s} value={s}>{label(s)}</option>)}</select></label><label className="block">Internal note<textarea className={`${control} mt-1 block w-full`} value={note} onChange={e => setNote(e.target.value)} maxLength={2000} rows={3} placeholder="For example: Called customer; site visit arranged for Friday." /></label><button disabled={saving || opening} className="rounded-lg bg-[#BC2229] px-5 py-3 font-semibold text-white">{saving ? 'Saving…' : 'Save follow-up'}</button></form><h3 className="mt-6 font-bold">Follow-up history</h3>{history.length === 0 && <p className="mt-2 text-sm text-gray-500">No follow-up recorded yet.</p>}<ol className="mt-3 space-y-4">{history.map(entry => <li key={entry.id} className="border-l-2 pl-3"><p className="text-sm font-semibold">{label(entry.status)} · {entry.actorName}</p><p className="whitespace-pre-wrap break-words text-sm">{entry.note}</p><p className="text-xs text-gray-500">{date(entry.createdAt)}</p></li>)}</ol></> : <p className="text-gray-500">Select an enquiry to read its details and add follow-up notes.</p>}</section></div>
  </main></AppShell>;
}
