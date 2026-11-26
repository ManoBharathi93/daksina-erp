'use client';

import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import { Decimal } from 'decimal.js';
import { MetricCard, PageHeading } from '@/components/workspace/WorkspaceUI';
import { AppShell } from '@/components/layout/AppShell';

type Payment = { id: string; receivedDate: string; amount: string; note: string | null; receiptStorageKey: string | null };
type Invoice = { id: string; invoiceNumber: string; invoiceDate: string; company: string; description: string; basicAmount: string; gstPercent: string; gstAmount: string; totalAmount: string; receivedAmount: string; balance: string; status: string; receivedDate: string | null; invoiceStorageKey: string | null; payments: Payment[] };
type Register = { entries: Invoice[]; companies: string[]; summary: { count: number; basic: string; gst: string; total: string; received: string; pending: string; receivedCount: number; pendingCount: number } };
const today = () => { const now = new Date(); return `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`; };
const money = (value: string | number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(Number(value));
const field = 'mt-1 w-full rounded-xl border border-zinc-300 bg-white px-3 py-2.5 text-sm text-zinc-900 focus:border-red-600 focus:outline-none';
const button = 'rounded-xl bg-red-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-800 disabled:opacity-50';

export default function InvoiceRegisterPage() {
  const [month, setMonth] = useState(today().slice(0, 7));
  const [company, setCompany] = useState('');
  const [data, setData] = useState<Register | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [paying, setPaying] = useState<Invoice | null>(null);
  const [basic, setBasic] = useState('');
  const [gstChoice, setGstChoice] = useState('18');
  const [customGst, setCustomGst] = useState('');
  const gstPercent = gstChoice === 'custom' ? customGst : gstChoice;
  const calculated = useMemo(() => { try { const amount = new Decimal(basic || 0); const rate = new Decimal(gstPercent || 0); if (amount.lt(0) || rate.lt(0) || rate.gt(100)) return null; const gst = amount.times(rate).div(100).toDecimalPlaces(2, Decimal.ROUND_HALF_UP); return { gst: gst.toFixed(2), total: amount.plus(gst).toFixed(2) }; } catch { return null; } }, [basic, gstPercent]);
  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/invoice-register?month=${encodeURIComponent(month)}&company=${encodeURIComponent(company)}`, { cache: 'no-store' });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || 'Could not load register.');
      setData(body); setError('');
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not load register.'); }
  }, [month, company]);
  useEffect(() => { queueMicrotask(() => { void load(); }); }, [load]);
  async function submit(event: React.FormEvent<HTMLFormElement>, path: string, success: string) {
    event.preventDefault(); setBusy(true); setError(''); setNotice('');
    try {
      const form = new FormData(event.currentTarget);
      const res = await fetch(path, { method: 'POST', body: form });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || 'Could not save.');
      if (path === '/api/invoice-register') { setMonth(String(form.get('invoiceDate')).slice(0, 7)); setCompany(''); }
      setShowForm(false); setPaying(null); setBasic(''); setNotice(success); await load();
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not save.'); }
    finally { setBusy(false); }
  }
  const s = data?.summary;
  return <AppShell><div className="space-y-6">
    <PageHeading eyebrow="Finance" title="Monthly invoice register" description="All companies in one monthly register. Record each payment to keep outstanding balances accurate." actions={<button className="workspace-button primary" onClick={() => { setShowForm(!showForm); setPaying(null); setError(''); }}>+ Add invoice</button>} />
    {error && <p role="alert" className="rounded-xl border border-red-300 bg-red-50 p-3 text-sm text-red-800">{error}</p>}{notice && <p role="status" className="rounded-xl border border-green-300 bg-green-50 p-3 text-sm text-green-800">{notice}</p>}
    <section className="workspace-panel p-4"><div className="flex flex-wrap gap-4"><label className="text-sm font-medium">Invoice month<input type="month" className={field} value={month} onChange={e => { setMonth(e.target.value); setCompany(''); }} /></label><label className="text-sm font-medium">Company<select className={field} value={company} onChange={e => setCompany(e.target.value)}><option value="">All companies</option>{data?.companies.map(name => <option key={name} value={name}>{name}</option>)}</select></label></div></section>
    <div className="workspace-metrics"><MetricCard label="Invoices" value={s?.count ?? 0} detail="In selected month" /><MetricCard label="Basic amount" value={money(s?.basic || 0)} detail="Before GST" /><MetricCard label="GST charged" value={money(s?.gst || 0)} detail="On selected invoices" /><MetricCard label="Total invoiced" value={money(s?.total || 0)} detail="Including GST" /><MetricCard label="Amount received" value={money(s?.received || 0)} detail="Across all recorded payments" /><MetricCard label="Still pending" value={money(s?.pending || 0)} detail="Unpaid balance" /><MetricCard label="Received invoices" value={s?.receivedCount ?? 0} detail="Fully paid" /><MetricCard label="Pending invoices" value={s?.pendingCount ?? 0} detail="Open or partly paid" /></div>
    {showForm && <section className="workspace-panel p-5"><h2 className="text-lg font-semibold">New invoice</h2><form className="mt-4 grid gap-4 md:grid-cols-2" onSubmit={e => void submit(e, '/api/invoice-register', 'Invoice added to the monthly register.')}><label className="text-sm">Invoice date *<input className={field} required name="invoiceDate" type="date" defaultValue={month === today().slice(0, 7) ? today() : `${month}-01`} /></label><label className="text-sm">Invoice number *<input className={field} required maxLength={100} name="invoiceNumber" /></label><label className="text-sm">Company *<input className={field} required name="company" maxLength={200} list="invoice-companies" placeholder="Enter or choose a company" /><datalist id="invoice-companies">{data?.companies.map(name => <option key={name} value={name} />)}</datalist></label><label className="text-sm">Description *<input className={field} required name="description" maxLength={1000} /></label><label className="text-sm">Basic amount *<input className={field} required name="basicAmount" type="number" min="0.01" step="0.01" value={basic} onChange={e => setBasic(e.target.value)} /></label><div className="grid grid-cols-2 gap-2"><label className="text-sm">GST % *<select className={field} value={gstChoice} onChange={e => setGstChoice(e.target.value)}><option value="5">5%</option><option value="12">12%</option><option value="18">18%</option><option value="28">28%</option><option value="custom">Custom</option></select></label>{gstChoice === 'custom' && <label className="text-sm">Custom GST %<input className={field} type="number" min="0" max="100" step="0.01" required value={customGst} onChange={e => setCustomGst(e.target.value)} /></label>}<input type="hidden" name="gstPercent" value={gstPercent} /></div><div className="rounded-xl bg-zinc-50 p-3 text-sm">GST amount: <strong>{money(calculated?.gst || 0)}</strong><br />Total including GST: <strong>{money(calculated?.total || 0)}</strong></div><label className="text-sm">Invoice copy (PDF or image)<input className={field} name="invoiceFile" type="file" accept=".pdf,.jpg,.jpeg,.png,.webp" /></label><div className="md:col-span-2"><button className={button} disabled={busy || !calculated}>Save invoice</button> <button type="button" className="ml-3 text-sm underline" onClick={() => setShowForm(false)}>Cancel</button></div></form></section>}
    {paying && <section className="workspace-panel p-5"><h2 className="text-lg font-semibold">Record payment for {paying.invoiceNumber}</h2><p className="mt-1 text-sm text-zinc-600">Remaining balance: {money(paying.balance)}</p><form className="mt-4 grid gap-4 md:grid-cols-2" onSubmit={e => void submit(e, `/api/invoice-register/${paying.id}/payments`, 'Payment recorded.')}><label className="text-sm">Amount received *<input className={field} required name="amount" type="number" min="0.01" max={paying.balance} step="0.01" /></label><label className="text-sm">Received date *<input className={field} required name="receivedDate" type="date" defaultValue={today()} /></label><label className="text-sm">Payment receipt copy<input className={field} name="receiptFile" type="file" accept=".pdf,.jpg,.jpeg,.png,.webp" /></label><label className="text-sm">Note<input className={field} name="note" maxLength={500} /></label><div className="md:col-span-2"><button className={button} disabled={busy}>Save payment</button> <button type="button" className="ml-3 text-sm underline" onClick={() => setPaying(null)}>Cancel</button></div></form></section>}
    <section className="workspace-panel overflow-x-auto"><div className="workspace-panel-heading"><h2>{month} invoices</h2><p>{data?.entries.length || 0} entries · {company || 'All companies'}</p></div><table className="workspace-table"><thead><tr><th>Date / number</th><th>Company / description</th><th>Basic</th><th>GST</th><th>Total</th><th>Received</th><th>Pending</th><th>Status / last received</th><th>Copies / action</th></tr></thead><tbody>{data?.entries.map(row => <Fragment key={row.id}><tr><td>{row.invoiceDate}<br /><strong>{row.invoiceNumber}</strong></td><td>{row.company}<small className="block text-zinc-500">{row.description}</small></td><td>{money(row.basicAmount)}</td><td>{row.gstPercent}%<small className="block">{money(row.gstAmount)}</small></td><td>{money(row.totalAmount)}</td><td>{money(row.receivedAmount)}</td><td>{money(row.balance)}</td><td>{row.status}<small className="block">{row.receivedDate || '—'}</small></td><td><div className="flex flex-col gap-1">{row.invoiceStorageKey && <a className="text-red-700 underline" href={`/api/invoice-register/${row.id}/files/invoice`}>Invoice</a>}{row.payments.length > 0 && <button className="text-left text-red-700 underline" onClick={() => setSelected(selected === row.id ? null : row.id)}>{selected === row.id ? 'Hide' : 'View'} payments ({row.payments.length})</button>}{Number(row.balance) > 0 && <button className="text-left text-red-700 underline" onClick={() => { setPaying(row); setShowForm(false); }}>Record payment</button>}</div></td></tr>{selected === row.id && <tr><td colSpan={9}><div className="space-y-1 rounded-xl bg-zinc-50 p-3 text-sm"><strong>Payment history</strong>{row.payments.map(payment => <div key={payment.id} className="flex flex-wrap gap-3"><span>{payment.receivedDate}</span><strong>{money(payment.amount)}</strong><span>{payment.note || ''}</span>{payment.receiptStorageKey && <a className="text-red-700 underline" href={`/api/invoice-register/${row.id}/files/receipt?payment=${payment.id}`}>Receipt copy</a>}</div>)}</div></td></tr>}</Fragment>)}{!data?.entries.length && <tr><td colSpan={9} className="workspace-empty">No invoices for this month and company.</td></tr>}</tbody></table></section>
  </div></AppShell>;
}
