'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, RefreshCw, ArrowRight, CheckCircle2 } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { PageHeading, MetricCard } from '@/components/workspace/WorkspaceUI';
import { presetRange, type PeriodPreset } from '@/services/dashboard-period';
import { AdminDashboard } from './AdminDashboard';
export interface DashboardSummary {
  totalApprovedBudget: string;
  totalActualIncurredCost: string;
  totalApprovedCommitments: string;
  totalBudgetRemaining: string;
  totalBudgetRemainingAfterCommitments: string;
  overallBudgetUtilisationPercent: string;
  totalContractValue: string;
  totalInvoicedRevenue: string;
  totalCashCollected: string;
  totalOutstandingReceivables: string;
  totalActualProfit: string;
  overallProfitMarginPercent: string;
  totalForecastFinalCost: string;
  totalForecastProfit: string;
  overallForecastMarginPercent: string;
  projectsOverBudgetCount: number;
  projectsWithIncompleteDataCount: number;
  totalUnapprovedExpenses: string;
  unapprovedExpenseCount: number;
  totalOverdueReceivables: string;
  overdueInvoiceCount: number;
  totalPayrollNetPayable: string;
  totalPayrollPaid: string;
  totalPayrollOutstanding: string;
}

export interface ProjectFinancial {
  status: string;
  progressPercent: string;
  siteLocation: string;
  projectId: string;
  projectCode: string;
  projectName: string;
  approvedBudget: string;
  actualIncurredCost: string;
  approvedCommitments: string;
  budgetRemaining: string;
  budgetUtilisationPercent: string;
  contractValue: string;
  invoicedRevenue: string;
  cashCollected: string;
  outstandingReceivables: string;
  actualProfit: string;
  actualProfitMarginPercent: string;
  forecastFinalCost: string;
  forecastProfit: string;
  forecastProfitMarginPercent: string;
  isOverBudget: boolean;
  hasUnallocatedLabour: boolean;
  isProfitCalculationComplete: boolean;
  unapprovedExpenseCount: number;
  overdueInvoiceCount: number;
}


export type Operations = { date: string; employees: number; checkedIn: number; onLeave: number; attendanceSites: {site:string;expected:number;present:number;onLeave:number}[]; pendingLeave: number | null; pendingAttendance: number | null; newEnquiries: number | null };
export type DashboardPeriod = { from:string; to:string; approvedExpenses:string; approvedExpenseCount:number; pendingExpenses:number; submittedReports:number; reportProjects:number; expenseProjects:{projectId:string;projectCode:string;projectName:string;site:string;count:number;total:string}[]; expenseSites:{site:string;count:number;total:string}[]; recentReports:{id:string;date:string;project:string;site:string;work:string}[] };
const money = (value: string | number) => '₹' + Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
export default function DashboardPage() {
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [projects, setProjects] = useState<ProjectFinancial[]>([]);
  const [operations, setOperations] = useState<Operations | null>(null);
  const [role, setRole] = useState('');
  const [period, setPeriod] = useState<DashboardPeriod | null>(null);
  const [scope, setScope] = useState<'all' | 'project' | 'site'>('all');
  const [scopeValue, setScopeValue] = useState('');
  const [availableProjects, setAvailableProjects] = useState<{id:string;name:string;site:string;code:string}[]>([]);
  const [preset, setPreset] = useState<PeriodPreset>('today');
  const [range, setRange] = useState(() => presetRange('today'));
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [view, setView] = useState('overview');
  const [query, setQuery] = useState('');
  const [site, setSite] = useState('');
  const [status, setStatus] = useState('');
  async function refresh() {
    if (scope !== 'all' && !scopeValue) { setLoading(false); setError(''); return; }
    setLoading(true); setError('');
    try {
      const response = await fetch('/api/dashboard?' + new URLSearchParams({ ...range, scope, scopeValue }));
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not load dashboard.');
      setSummary(data.summary); setProjects(data.projects); setOperations(data.operations); setRole(data.role); setPeriod(data.period); setAvailableProjects(data.availableProjects || []);
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not load dashboard.'); }
    finally { setLoading(false); }
  }
  useEffect(() => { void refresh(); }, [range.from, range.to, scope, scopeValue]);
  function selectPreset(value: Exclude<PeriodPreset,'custom'>) { setPreset(value); setRange(presetRange(value)); }
  const shown = projects.filter(p => (!site || p.siteLocation === site) && (!status || p.status === status) && (p.projectName + ' ' + p.projectCode).toLowerCase().includes(query.toLowerCase()));
  const active = projects.filter(p => ['planning', 'in_progress', 'on_hold'].includes(p.status)).length;
  const attention = projects.filter(p => p.isOverBudget || !p.isProfitCalculationComplete || p.unapprovedExpenseCount > 0);
  const actions = [
    ...(operations?.newEnquiries != null ? [{ label: 'New website enquiries', count: operations.newEnquiries, href: '/admin/enquiries', description: 'Read the brief and contact the visitor' }] : []),
    ...(operations?.pendingLeave != null ? [{ label: 'Leave requests', count: operations.pendingLeave, href: '/leaves', description: 'Review dates and approve or decline' }] : []),
    ...(operations?.pendingAttendance != null ? [{ label: 'Attendance exceptions', count: operations.pendingAttendance, href: '/attendance/review', description: 'Review entries that need attention' }] : []),
  ].filter(a => a.count > 0);
  return <AppShell><div className="space-y-6">
    <PageHeading eyebrow="Your business at a glance" title="Company overview" description="A clear view of your team, project costs and the work that needs attention." actions={<><button className="workspace-button" onClick={refresh} disabled={loading}><RefreshCw size={14} className={loading ? 'animate-spin' : ''} />Refresh</button><Link className="workspace-button primary" href="/projects">Open projects<ArrowUpRight size={15} /></Link></>} />
    <div className="grid gap-3 md:grid-cols-2"><Link href="/operations/workshop" className="workspace-panel p-5 hover:border-red-400"><strong className="block text-lg">Workshop</strong><span className="mt-1 block text-sm text-zinc-500">Electricity bills, raw material inward, production and dispatch records →</span></Link><Link href="/operations/consumables" className="workspace-panel p-5 hover:border-red-400"><strong className="block text-lg">Sites / Projects</strong><span className="mt-1 block text-sm text-zinc-500">Project consumables, transportation costs and site records →</span></Link></div>
    {error && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error} <button onClick={refresh} className="ml-2 underline">Try again</button></div>}
    {role === 'owner_admin' && summary && period && <AdminDashboard summary={summary} projects={projects} operations={operations} period={period} preset={preset} range={range} selectPreset={selectPreset} setPreset={setPreset} setRange={setRange} scope={scope} scopeValue={scopeValue} setScope={setScope} setScopeValue={setScopeValue} availableProjects={availableProjects} />}
    {role !== 'owner_admin' && <>
    {role === 'owner_admin' && <div className="workspace-panel flex flex-wrap items-center justify-between gap-3 p-4"><div><p className="text-sm font-semibold">Activity period</p><p className="text-xs text-zinc-500">Expenses and daily reports from {range.from} to {range.to} · IST</p></div><div className="flex flex-wrap items-center gap-2">{([['today','Today'],['week','This week'],['month','This month']] as const).map(([value,label])=><button key={value} className={'workspace-button '+(preset===value?'primary':'')} onClick={()=>selectPreset(value)}>{label}</button>)}<button className={'workspace-button '+(preset==='custom'?'primary':'')} onClick={()=>setPreset('custom')}>Custom</button></div>{preset==='custom'&&<div className="flex w-full flex-wrap gap-3 border-t pt-3"><label className="text-xs font-semibold">From<input type="date" max={range.to} className="mt-1 block rounded-lg border p-2" value={range.from} onChange={e=>setRange(current=>({...current,from:e.target.value}))}/></label><label className="text-xs font-semibold">To<input type="date" min={range.from} max={presetRange('today').to} className="mt-1 block rounded-lg border p-2" value={range.to} onChange={e=>setRange(current=>({...current,to:e.target.value}))}/></label></div>}</div>}
    {loading && !summary ? <p role="status" className="workspace-empty">Loading your latest records…</p> : summary && <>
      {role==='owner_admin'&&period&&<><div className="workspace-metrics"><MetricCard label="Approved site expenses in period" value={money(period.approvedExpenses)} detail={`${period.approvedExpenseCount} expense entries · ${period.pendingExpenses} awaiting approval`} /><MetricCard label="Daily reports submitted" value={period.submittedReports} detail={`${period.reportProjects} projects reported in period`} /></div><div className="grid gap-5 xl:grid-cols-2"><section className="workspace-panel"><div className="workspace-panel-heading"><div><h2>Expenses by project and site</h2><p>Approved expenses only · {period.from} to {period.to}</p></div></div><div className="overflow-x-auto"><table className="workspace-table"><thead><tr><th>Project / site</th><th>Entries</th><th className="text-right">Amount</th></tr></thead><tbody>{period.expenseProjects.map(item=><tr key={item.projectId}><td><Link href={'/projects/'+item.projectId} className="font-semibold hover:text-red-700">{item.projectName}</Link><p className="text-xs text-zinc-500">{item.projectCode} · {item.site}</p></td><td>{item.count}</td><td className="numeric">{money(item.total)}</td></tr>)}{!period.expenseProjects.length&&<tr><td colSpan={3} className="workspace-empty">No approved project expenses in this period.</td></tr>}</tbody></table></div></section><section className="workspace-panel"><div className="workspace-panel-heading"><div><h2>Recent daily reports</h2><p>Submitted progress from your sites.</p></div><Link href="/daily-reports">View all →</Link></div><div className="divide-y divide-stone-200">{period.recentReports.map(item=><Link key={item.id} href="/daily-reports" className="block p-4 hover:bg-stone-50"><p className="text-sm font-semibold">{item.project} <span className="font-normal text-zinc-500">· {item.site}</span></p><p className="mt-1 text-xs text-zinc-500">{item.date} · {item.work}</p></Link>)}{!period.recentReports.length&&<p className="workspace-empty">No submitted reports in this period.</p>}</div></section></div></>}
      {role==='owner_admin'&&period&&period.expenseSites.length>0&&<section className="workspace-panel p-5"><h2 className="text-sm font-semibold">Site totals for selected period</h2><div className="mt-3 flex flex-wrap gap-2">{period.expenseSites.map(item=><div key={item.site} className="min-w-44 flex-1 rounded-lg border border-stone-200 bg-stone-50 p-3"><p className="text-xs text-zinc-500">{item.site} · {item.count} entries</p><p className="mt-1 text-lg font-semibold">{money(item.total)}</p></div>)}</div></section>}
      {role==='owner_admin'&&operations&&operations.attendanceSites.length>0&&<section className="workspace-panel"><div className="workspace-panel-heading"><div><h2>Attendance by site today</h2><p>{operations.date} · confirmed check-ins and approved leave</p></div><Link href="/attendance/review">Review exceptions →</Link></div><div className="overflow-x-auto"><table className="workspace-table"><thead><tr><th>Site</th><th>Employees</th><th>Checked in</th><th>On leave</th><th>Not checked in</th></tr></thead><tbody>{operations.attendanceSites.map(item=><tr key={item.site}><td className="font-semibold">{item.site}</td><td>{item.expected}</td><td className="text-emerald-700">{item.present}</td><td>{item.onLeave}</td><td>{Math.max(0,item.expected-item.present-item.onLeave)}</td></tr>)}</tbody></table></div></section>}
      <div className="workspace-metrics">
        <MetricCard label="Active projects" value={active} detail={projects.length + ' projects in total'} />
        <MetricCard label="Employees" value={operations?.employees ?? '—'} detail="Active and on-leave employee records" />
        <MetricCard label="Checked in today" value={operations?.checkedIn ?? '—'} detail={operations ? operations.date + ' · confirmed check-ins · IST' : 'Today · IST'} tone="positive" />
        <MetricCard label="On leave today" value={operations?.onLeave ?? '—'} detail="Approved leave covering today" />
      </div>
      <div className="workspace-tabs" aria-label="Dashboard views"><button aria-pressed={view === 'overview'} onClick={() => setView('overview')}>Overview</button><button aria-pressed={view === 'finance'} onClick={() => setView('finance')}>Financial details</button></div>
      <p className="text-xs text-zinc-500">Financial totals cover all recorded projects and pay periods. Project-list filters below do not change these totals.</p>
      <div className="workspace-metrics">
        <MetricCard label="Project costs to date" value={money(summary.totalActualIncurredCost)} detail="Approved expenses and allocated labour" />
        <MetricCard label="Customer payments received" value={money(summary.totalCashCollected)} detail="Receipts allocated to invoices" tone="positive" />
        <MetricCard label="Customer balance due" value={money(summary.totalOutstandingReceivables)} detail="Recorded invoices less allocated receipts" tone={Number(summary.totalOutstandingReceivables) > 0 ? 'warning' : ''} />
        <MetricCard label="Unpaid salaries" value={money(summary.totalPayrollOutstanding)} detail="Outstanding across calculated pay periods" tone={Number(summary.totalPayrollOutstanding) > 0 ? 'warning' : ''} />
      </div>
      {view === 'overview' ? <div className="grid gap-5 xl:grid-cols-[1fr_1.35fr]">
        <section className="workspace-panel"><div className="workspace-panel-heading"><div><h2>Your next actions</h2><p>Open a task to continue where it matters.</p></div></div>
          <div className="divide-y divide-[#eef0e8]">{actions.map(action => <Link className="flex items-center justify-between gap-3 px-5 py-4 hover:bg-stone-50" key={action.href} href={action.href}><div><p className="text-sm font-semibold">{action.label}</p><p className="mt-1 text-xs text-zinc-500">{action.description}</p></div><span className="workspace-badge warn">{action.count}<ArrowRight size={12} className="ml-2" /></span></Link>)}
          {summary.unapprovedExpenseCount > 0 && <Link href="/projects" className="flex items-center justify-between gap-3 px-5 py-4"><div><p className="text-sm font-semibold">Project expenses to review</p><p className="mt-1 text-xs text-zinc-500">{money(summary.totalUnapprovedExpenses)} awaiting approval</p></div><span className="workspace-badge warn">{summary.unapprovedExpenseCount}</span></Link>}
          {actions.length === 0 && summary.unapprovedExpenseCount === 0 && <div className="workspace-empty"><CheckCircle2 className="mx-auto mb-3 text-emerald-600" size={24} /><strong>No pending items in these queues</strong><p>Review your projects and pay periods as part of your daily routine.</p></div>}</div>
          <div className="flex flex-wrap gap-2 border-t p-4"><Link className="workspace-button" href="/projects">Review projects</Link>{['owner_admin', 'accountant'].includes(role) && <Link className="workspace-button" href="/payroll">Review payroll</Link>}</div>
        </section>
        <section className="workspace-panel"><div className="workspace-panel-heading"><div><h2>Projects needing attention</h2><p>Budget, cost completeness and expense approvals.</p></div></div>
          {attention.length ? <div className="divide-y divide-[#eef0e8]">{attention.slice(0, 5).map(project => <Link href={'/projects/' + project.projectId} key={project.projectId} className="flex items-start justify-between gap-4 px-5 py-4 hover:bg-stone-50"><div><p className="text-sm font-semibold">{project.projectName}</p><p className="mt-1 text-xs text-zinc-500">{project.projectCode} · {project.siteLocation}</p><div className="mt-2 flex flex-wrap gap-2">{project.isOverBudget && <span className="workspace-badge bad">Over budget</span>}{!project.isProfitCalculationComplete && <span className="workspace-badge warn">Labour costs incomplete</span>}{project.unapprovedExpenseCount > 0 && <span className="workspace-badge warn">{project.unapprovedExpenseCount} expenses to review</span>}</div></div><ArrowUpRight size={16} className="shrink-0 text-zinc-400" /></Link>)}{attention.length > 5 && <Link className="block p-4 text-sm text-red-700" href="/projects">View all {attention.length} projects needing attention →</Link>}</div> : <p className="workspace-empty">No budget or cost-completeness alerts in the recorded projects.</p>}
        </section>
      </div> : <div className="space-y-5">
        <div className="workspace-metrics">
          <MetricCard label="Approved project budget" value={money(summary.totalApprovedBudget)} detail="Current approved budgets" />
          <MetricCard label="Budget remaining" value={money(summary.totalBudgetRemaining)} detail="Approved budget less costs to date" />
          <MetricCard label="Committed costs" value={money(summary.totalApprovedCommitments)} detail="Active commitments, not yet incurred" />
          <MetricCard label="Recorded project profit" value={money(summary.totalActualProfit)} detail={summary.projectsWithIncompleteDataCount ? 'Excludes projects with incomplete labour costs' : 'Invoiced revenue less recorded costs'} tone={Number(summary.totalActualProfit) < 0 ? 'negative' : 'positive'} />
        </div>
        <div className="workspace-panel p-5"><h2 className="text-sm font-semibold">Forecast at project completion</h2><p className="mt-2 text-xs leading-6 text-zinc-500">Expected profit: <strong className="text-zinc-800">{money(summary.totalForecastProfit)}</strong>. Based on contract value of {money(summary.totalContractValue)} and estimated final cost of {money(summary.totalForecastFinalCost)}. This is an estimate, not money received.</p></div>
      </div>}
      <section className="workspace-panel"><div className="workspace-panel-heading"><div><h2>Project snapshot</h2><p>Progress, spend and the next place to look.</p></div><Link href="/projects">All projects →</Link></div>
        <div className="flex flex-wrap gap-3 border-b border-[#eef0e8] p-4"><input aria-label="Search projects" className="min-w-0 flex-1 rounded-lg border px-3 py-2 text-xs" value={query} onChange={e => setQuery(e.target.value)} placeholder="Search project name or code…" /><select aria-label="Project site" className="max-w-full rounded-lg border px-3 py-2 text-xs" value={site} onChange={e => setSite(e.target.value)}><option value="">All sites</option>{[...new Set(projects.map(p => p.siteLocation))].map(s => <option key={s}>{s}</option>)}</select><select aria-label="Project status" className="rounded-lg border px-3 py-2 text-xs" value={status} onChange={e => setStatus(e.target.value)}><option value="">All statuses</option>{['planning', 'in_progress', 'on_hold', 'completed', 'cancelled'].map(s => <option key={s} value={s}>{s.replaceAll('_', ' ')}</option>)}</select></div>
        <div className="overflow-x-auto"><table className="workspace-table"><thead><tr><th>Project / site</th><th>Progress</th><th className="text-right">Budget</th><th className="text-right">Cost to date</th><th>Cost status</th><th><span className="sr-only">Open</span></th></tr></thead><tbody>{shown.map(project => <tr key={project.projectId}><td><Link href={'/projects/' + project.projectId} className="font-semibold hover:text-red-700">{project.projectName}</Link><p className="mt-1 text-[11px] text-zinc-500">{project.projectCode} · {project.siteLocation}</p></td><td><span className="text-xs">{project.progressPercent}%</span><progress className="mt-2 block h-1.5 w-24 accent-[#47725c]" max={100} value={Number(project.progressPercent)} aria-label={project.projectName + ' progress'} /></td><td className="numeric">{money(project.approvedBudget)}</td><td className="numeric">{money(project.actualIncurredCost)}</td><td><span className={'workspace-badge ' + (!project.isProfitCalculationComplete ? 'warn' : project.isOverBudget ? 'bad' : 'good')}>{!project.isProfitCalculationComplete ? 'Costs incomplete' : project.isOverBudget ? 'Over budget' : 'Within budget'}</span></td><td><Link aria-label={'Open ' + project.projectName} href={'/projects/' + project.projectId}><ArrowUpRight size={16} /></Link></td></tr>)}{!shown.length && <tr><td colSpan={6} className="workspace-empty">{projects.length ? 'No projects match these filters.' : 'No projects yet. Create a customer, then add your first project.'}</td></tr>}</tbody></table></div>
      </section>
    </>}
    </>}
  </div></AppShell>;
}
