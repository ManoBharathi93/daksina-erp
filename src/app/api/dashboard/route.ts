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
} from '@/db/schema';
import { eq, inArray } from 'drizzle-orm';
import { AuthService } from '@/services/auth';
import { FinancialCalculatorService } from '@/services/financial-calculator';
import { Decimal } from 'decimal.js';

export async function GET() {
  try {
    const session = await AuthService.getSession();
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized: Session required.' }, { status: 401 });
    }

    if (!AuthService.hasPermission(session.role, 'view_dashboard')) {
      return NextResponse.json({ error: 'Forbidden: Insufficient privileges.' }, { status: 403 });
    }

    // 1. Fetch all projects
    const allProjects = await db.select().from(projects);

    const projectResults = [];
    let unapprovedExpenseTotal = new Decimal(0);
    let unapprovedExpenseCount = 0;
    let overdueReceivablesTotal = new Decimal(0);
    let overdueInvoiceCount = 0;
    const now = new Date();

    for (const p of allProjects) {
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

      projectResults.push(finMetrics);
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

    return NextResponse.json({
      summary: {
        ...summary,
        totalPayrollNetPayable: totalPayrollNetPayable.toFixed(2),
        totalPayrollPaid: totalPayrollPaid.toFixed(2),
        totalPayrollOutstanding: totalPayrollOutstanding.toFixed(2),
      },
      projects: projectResults,
    });
  } catch (error: any) {
    console.error('[Dashboard API Error]', error);
    return NextResponse.json({ error: 'Failed to compute dashboard metrics.' }, { status: 500 });
  }
}
