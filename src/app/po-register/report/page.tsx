import { notFound } from 'next/navigation';
import { AuthService } from '@/services/auth';
import { getPoRegister, poRoles } from '@/services/po-register';

const money = (value: string | number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(Number(value));

export default async function CustomerPoMonthlyReport({ searchParams }: { searchParams: Promise<{ month?: string; customer?: string; search?: string }> }) {
  const session = await AuthService.getSession();
  if (!session || !poRoles.has(session.role)) notFound();
  const query = await searchParams;
  const month = query.month || '';
  let register;
  try { register = await getPoRegister(session, month, query.customer || '', query.search || ''); } catch { notFound(); }
  const customer = register.customers.find(c => c.id === query.customer)?.name || 'All customers';
  return <main className="mx-auto max-w-7xl bg-white p-8 text-zinc-900 print:max-w-none print:p-0">
    <div className="mb-6 flex items-start justify-between gap-4"><div><p className="text-xs font-bold tracking-widest text-red-700">DAKSINA TECHNO FAB</p><h1 className="mt-2 text-3xl font-bold">Monthly customer PO report</h1><p className="mt-1 text-sm text-zinc-600">PO month: {month} · {customer} · {register.entries.length} records</p></div><span className="rounded-lg border px-4 py-2 text-sm print:hidden">Use your browser&apos;s Print command</span></div>
    <div className="mb-6 grid grid-cols-3 gap-3 text-sm"><div className="rounded-lg border p-3">POs received<br /><strong className="text-xl">{register.summary.count}</strong></div><div className="rounded-lg border p-3">Original basic value<br /><strong className="text-xl">{money(register.summary.basic)}</strong></div><div className="rounded-lg border p-3">Additional value<br /><strong className="text-xl">{money(register.summary.additions)}</strong></div><div className="rounded-lg border p-3">Revised basic value<br /><strong className="text-xl">{money(register.summary.revised)}</strong></div><div className="rounded-lg border p-3">Active POs<br /><strong className="text-xl">{register.summary.active}</strong></div><div className="rounded-lg border p-3">Completed POs<br /><strong className="text-xl">{register.summary.completed}</strong></div></div>
    <div className="overflow-x-auto"><table className="w-full border-collapse text-left text-xs"><thead><tr>{['Date', 'PO number', 'Customer', 'Project / site', 'Original basic', 'Additional', 'Revised basic', 'GST', 'Total incl GST', 'Status'].map(label => <th key={label} className="border-b p-2">{label}</th>)}</tr></thead><tbody>{register.entries.map(row => <tr key={row.id} className="break-inside-avoid"><td className="border-b p-2">{row.poDate}</td><td className="border-b p-2">{row.poNumber}</td><td className="border-b p-2">{row.customerName}</td><td className="border-b p-2">{row.projectName}<br />{row.siteLocation}</td><td className="border-b p-2">{money(row.amounts.basic)}</td><td className="border-b p-2">{money(row.amounts.additions)}</td><td className="border-b p-2">{money(row.amounts.revised)}</td><td className="border-b p-2">{row.gstPercent}%</td><td className="border-b p-2">{money(row.amounts.total)}</td><td className="border-b p-2 capitalize">{row.status}</td></tr>)}</tbody></table></div>
    <p className="mt-5 text-xs text-zinc-500">Values exclude cancelled POs from summary totals. GST is calculated on revised basic values. Additional POs remain attached to the month of their original PO.</p>
  </main>;
}
