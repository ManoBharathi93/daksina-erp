import { NextResponse } from 'next/server';
import { db } from '@/db';
import {
  projects,
  projectExpenses,
  projectCommitments,
  projectLabourAllocations,
  invoices,
  invoiceAllocations,
  payrollPeriods,
  dailyProgressReports,
} from '@/db/schema';
import { and, eq, gte, inArray, lte, sql } from 'drizzle-orm';
import { AuthService } from '@/services/auth';
import { FinancialCalculatorService } from '@/services/financial-calculator';
import { Decimal } from 'decimal.js';
import { istToday, presetRange, validRange } from '@/services/dashboard-period';
import { canAccessProject } from '@/services/daily-report-access';

export async function GET(req: Request) {
  try {
    const session = await AuthService.getSession();
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized: Session required.' }, { status: 401 });
    }

    if (!AuthService.hasPermission(session.role, 'view_dashboard')) {
      return NextResponse.json({ error: 'Forbidden: Insufficient privileges.' }, { status: 403 });
    }

    const url = new URL(req.url);
    const scope = session.role === 'owner_admin' ? (url.searchParams.get('scope') || 'all') : 'all';
    const scopeValue = session.role === 'owner_admin' ? (url.searchParams.get('scopeValue') || '') : '';
    if (!['all', 'project', 'site'].includes(scope)) return NextResponse.json({ error: 'Invalid dashboard scope.' }, { status: 400 });
    if (scope !== 'all' && !scopeValue) return NextResponse.json({ error: 'Choose a project or site.' }, { status: 400 });
    // 1. Fetch projects and apply the same scope to every project-backed figure.
    const allProjects = (await db.select().from(projects)).filter(p => canAccessProject(session, p));
    if (scope === 'project' && !allProjects.some(p => p.id === scopeValue)) return NextResponse.json({ error: 'Project not found.' }, { status: 404 });
    if (scope === 'site' && !allProjects.some(p => p.siteLocation === scopeValue)) return NextResponse.json({ error: 'Site not found.' }, { status: 404 });
    const selectedProjects = allProjects.filter(p => scope === 'all' || (scope === 'project' ? p.id === scopeValue : p.siteLocation === scopeValue));
    const selectedIds = selectedProjects.map(p => p.id);

    const projectResults = [];
    let unapprovedExpenseTotal = new Decimal(0);
    let unapprovedExpenseCount = 0;
    let overdueReceivablesTotal = new Decimal(0);
    let overdueInvoiceCount = 0;
    const now = new Date();

    for (const p of selectedProjects) {
      const expenses = await db.select().from(projectExpenses).where(eq(projectExpenses.projectId, p.id));
      const commitments = await db.select().from(projectCommitments).where(eq(projectCommitments.projectId, p.id));
      const labour = await db.select().from(projectLabourAllocations).where(eq(projectLabourAllocations.projectId, p.id));
      const invs = await db.select().from(invoices).where(eq(invoices.projectId, p.id));

      const invIds = invs.map((i) => i.id);
      let receiptsAllocated: any[] = [];
      if (invIds.length > 0) {
        receiptsAllocated = await db.select().from(invoiceAllocations).where(inArray(invoiceAllocations.invoiceId, invIds));
      }

      for (const e of expenses) {
        if (e.status === 'pending_approval') {
          unapprovedExpenseTotal = unapprovedExpenseTotal.plus(new Decimal(e.totalAmount));
          unapprovedExpenseCount++;
        }
      }

      for (const inv of invs) {
        if (inv.status !== 'draft' && inv.status !== 'cancelled' && inv.status !== 'paid') {
          if (inv.status === 'overdue' || (inv.dueDate && new Date(inv.dueDate) < now)) {
            overdueReceivablesTotal = overdueReceivablesTotal.plus(new Decimal(inv.grossAmount));
            overdueInvoiceCount++;
          }
        }
      }

      const finMetrics = FinancialCalculatorService.calculateProjectFinancials({
        projectId: p.id,
        projectCode: p.projectCode,
        projectName: p.name,
        approvedBudget: p.approvedBudget,
        contractValue: p.contractValue,
        estimatedRemainingCost: p.estimatedRemainingCost,
        isLabourCostAllocated: p.isLabourCostAllocated,
        expenses: expenses.map((e) => ({
          id: e.id,
          totalAmount: e.totalAmount,
          status: e.status as any,
          category: e.category,
        })),
        commitments: commitments.map((c) => ({
          id: c.id,
          committedAmount: c.committedAmount,
          status: c.status as any,
        })),
        labourAllocations: labour.map((l) => ({
          id: l.id,
          totalLabourCost: l.totalLabourCost,
        })),
        invoices: invs.map((i) => ({
          id: i.id,
          grossAmount: i.grossAmount,
          taxableValue: i.taxableValue,
          status: i.status as any,
          dueDate: i.dueDate,
        })),
        receiptsAllocated: receiptsAllocated.map((r) => ({
          allocatedAmount: r.allocatedAmount,
        })),
      });

      projectResults.push({ ...finMetrics, status: p.status, progressPercent: p.progressPercent, siteLocation: p.siteLocation });
    }

    // 2. Aggregate executive dashboard summary
    const summary = FinancialCalculatorService.calculateExecutiveDashboard(
      projectResults,
      unapprovedExpenseTotal.toFixed(2),
      unapprovedExpenseCount,
      overdueReceivablesTotal.toFixed(2),
      overdueInvoiceCount
    );

    // 3. Payroll totals across all periods
    const periods = await db.select().from(payrollPeriods);
    let totalPayrollNetPayable = new Decimal(0);
    let totalPayrollPaid = new Decimal(0);
    let totalPayrollOutstanding = new Decimal(0);

    for (const pr of periods) {
      if (pr.status !== 'draft') {
        totalPayrollNetPayable = totalPayrollNetPayable.plus(new Decimal(pr.netPayableTotal));
        totalPayrollPaid = totalPayrollPaid.plus(new Decimal(pr.paidTotal));
        totalPayrollOutstanding = totalPayrollOutstanding.plus(new Decimal(pr.outstandingTotal));
      }
    }

    const today = istToday(now);
    const defaultRange = presetRange('today', today);
    const from = url.searchParams.get('from') || defaultRange.from;
    const to = url.searchParams.get('to') || defaultRange.to;
    if (!validRange(from, to)) return NextResponse.json({ error: 'Select a valid date range of up to one year.' }, { status: 400 });
    const expenseRows = await db.select({ expense: projectExpenses, project: projects }).from(projectExpenses)
      .innerJoin(projects, eq(projectExpenses.projectId, projects.id))
      .where(and(gte(projectExpenses.expenseDate, from), lte(projectExpenses.expenseDate, to), inArray(projectExpenses.projectId, selectedIds)));
    const reportRows = await db.select({ report: dailyProgressReports, project: projects }).from(dailyProgressReports)
      .innerJoin(projects, eq(dailyProgressReports.projectId, projects.id))
      .where(and(gte(dailyProgressReports.reportDate, from), lte(dailyProgressReports.reportDate, to), inArray(dailyProgressReports.projectId, selectedIds)));
    const grouped = new Map<string, { projectId: string; projectCode: string; projectName: string; site: string; count: number; total: Decimal }>();
    const siteTotals = new Map<string, { site: string; count: number; total: Decimal }>();
    let approvedExpenses = new Decimal(0);
    let pendingExpenses = 0;
    for (const { expense, project } of expenseRows) {
      if (expense.status === 'pending_approval') { pendingExpenses++; continue; }
      if (expense.status !== 'approved') continue;
      approvedExpenses = approvedExpenses.plus(expense.totalAmount);
      const current = grouped.get(project.id) || { projectId: project.id, projectCode: project.projectCode, projectName: project.name, site: project.siteLocation, count: 0, total: new Decimal(0) };
      current.count++;
      current.total = current.total.plus(expense.totalAmount);
      grouped.set(project.id, current);
      const currentSite = siteTotals.get(project.siteLocation) || { site: project.siteLocation, count: 0, total: new Decimal(0) };
      currentSite.count++;
      currentSite.total = currentSite.total.plus(expense.totalAmount);
      siteTotals.set(project.siteLocation, currentSite);
    }
    const dailyReports = reportRows.filter(({ report }) => report.status === 'submitted');
    const employeeScope = session.role === 'project_manager'
      ? selectedIds.length ? sql`AND (assigned_project_id IN (${sql.join(selectedIds.map(id => sql`${id}`), sql`, `)}) OR (assigned_project_id IS NULL AND assigned_site IN (${sql.join([...new Set(selectedProjects.map(p => p.siteLocation))].map(site => sql`${site}`), sql`, `)})))` : sql`AND 1 = 0`
      : scope === 'project' ? sql`AND assigned_project_id = ${scopeValue}` : scope === 'site' ? sql`AND assigned_site = ${scopeValue}` : sql``;
    const scopedEmployeeIds = sql`SELECT id FROM employees WHERE employment_status IN ('active', 'on_leave') ${employeeScope}`;
    const operationalResult = await db.execute(sql`
      SELECT
        (SELECT count(*)::int FROM employees WHERE employment_status IN ('active', 'on_leave') ${employeeScope}) AS employees,
        (SELECT count(DISTINCT employee_id)::int FROM attendance_records WHERE employee_id IN (${scopedEmployeeIds}) AND attendance_date = ${today} AND check_type = 'in' AND review_status IN ('approved', 'auto_approved')) AS checked_in,
        (SELECT count(DISTINCT employee_id)::int FROM leave_requests WHERE employee_id IN (${scopedEmployeeIds}) AND status = 'approved' AND start_date <= ${today} AND end_date >= ${today}) AS on_leave
    `);
    const counts = operationalResult.rows[0];
    const attendanceSites = session.role === 'owner_admin' ? await db.execute(sql`
      WITH checkins AS (
        SELECT DISTINCT employee_id FROM attendance_records
        WHERE attendance_date = ${today} AND check_type = 'in' AND review_status IN ('approved', 'auto_approved')
      ), approved_leaves AS (
        SELECT DISTINCT employee_id FROM leave_requests
        WHERE status = 'approved' AND start_date <= ${today} AND end_date >= ${today}
      )
      SELECT COALESCE(NULLIF(TRIM(e.assigned_site), ''), 'Unassigned') AS site,
        count(*)::int AS expected,
        count(c.employee_id)::int AS present,
        count(l.employee_id) FILTER (WHERE c.employee_id IS NULL)::int AS on_leave
      FROM employees e
      LEFT JOIN checkins c ON c.employee_id = e.id
      LEFT JOIN approved_leaves l ON l.employee_id = e.id
      WHERE e.employment_status IN ('active', 'on_leave') ${scope === 'project' ? sql`AND e.assigned_project_id = ${scopeValue}` : scope === 'site' ? sql`AND e.assigned_site = ${scopeValue}` : sql``}
      GROUP BY 1 ORDER BY 1
    `) : null;
    const pendingLeave = AuthService.hasPermission(session.role, 'approve_leave') && session.role !== 'project_manager' ? await db.execute(sql`SELECT count(*)::int AS count FROM leave_requests WHERE status = 'pending'`) : null;
    const pendingAttendance = AuthService.hasPermission(session.role, 'review_attendance') && session.role !== 'project_manager' ? await db.execute(sql`SELECT count(*)::int AS count FROM attendance_records WHERE review_status = 'flagged'`) : null;
    const newEnquiries = session.role === 'owner_admin' ? await db.execute(sql`SELECT count(*)::int AS count FROM website_enquiries WHERE status = 'new'`) : null;

    return NextResponse.json({
      role: session.role,
      scope: { type: scope, value: scopeValue },
      availableProjects: session.role === 'owner_admin' ? allProjects.map(p => ({ id: p.id, name: p.name, site: p.siteLocation, code: p.projectCode })) : [],
      operations: { date: today, employees: Number(counts.employees), checkedIn: Number(counts.checked_in), onLeave: Number(counts.on_leave),
        attendanceSites: attendanceSites ? attendanceSites.rows.map(row => ({ site: String(row.site), expected: Number(row.expected), present: Number(row.present), onLeave: Number(row.on_leave) })) : [],
        pendingLeave: pendingLeave ? Number(pendingLeave.rows[0].count) : null,
        pendingAttendance: pendingAttendance ? Number(pendingAttendance.rows[0].count) : null,
        newEnquiries: newEnquiries ? Number(newEnquiries.rows[0].count) : null },
      period: session.role === 'owner_admin' ? { from, to, approvedExpenses: approvedExpenses.toFixed(2), approvedExpenseCount: expenseRows.filter(({ expense }) => expense.status === 'approved').length,
        pendingExpenses, submittedReports: dailyReports.length, reportProjects: new Set(dailyReports.map(({ project }) => project.id)).size,
        expenseProjects: [...grouped.values()].map(({ total, ...row }) => ({ ...row, total: total.toFixed(2) })).sort((a, b) => Number(b.total) - Number(a.total)),
        expenseSites: [...siteTotals.values()].map(({ total, ...row }) => ({ ...row, total: total.toFixed(2) })).sort((a, b) => Number(b.total) - Number(a.total)),
        recentReports: dailyReports.sort((a, b) => b.report.reportDate.localeCompare(a.report.reportDate)).slice(0, 5).map(({ report, project }) => ({ id: report.id, date: report.reportDate, project: project.name, site: project.siteLocation, work: (JSON.parse(report.workItems) as {name:string}[]).map(item => item.name).join(', ') })) } : null,
      summary: {
        ...summary,
        totalPayrollNetPayable: session.role === 'owner_admin' ? totalPayrollNetPayable.toFixed(2) : '0.00',
        totalPayrollPaid: session.role === 'owner_admin' ? totalPayrollPaid.toFixed(2) : '0.00',
        totalPayrollOutstanding: session.role === 'owner_admin' ? totalPayrollOutstanding.toFixed(2) : '0.00',
      },
      projects: projectResults,
    });
  } catch (error: any) {
    console.error('[Dashboard API Error]', error);
    return NextResponse.json({ error: 'Failed to compute dashboard metrics.' }, { status: 500 });
  }
}
