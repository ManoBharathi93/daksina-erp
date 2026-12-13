import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db';
import {
  projects,
  customers,
  users,
  projectBudgetRevisions,
  projectExpenses,
  projectCommitments,
  projectLabourAllocations,
  invoices,
  invoiceAllocations,
  employees,
  projectProgressUpdates,
} from '@/db/schema';
import { eq, desc, inArray } from 'drizzle-orm';
import { AuthService } from '@/services/auth';
import { FinancialCalculatorService } from '@/services/financial-calculator';
import { AuditService } from '@/services/audit';
import { canAccessProject } from '@/services/daily-report-access';

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await AuthService.getSession();
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized: Session required.' }, { status: 401 });
    }

    const { id: projectId } = await params;

    const [project] = await db
      .select({
        project: projects,
        customer: customers,
        projectManager: {
          id: users.id,
          fullName: users.fullName,
        },
      })
      .from(projects)
      .innerJoin(customers, eq(projects.customerId, customers.id))
      .leftJoin(users, eq(projects.projectManagerId, users.id))
      .where(eq(projects.id, projectId))
      .limit(1);

    if (!project) {
      return NextResponse.json({ error: 'Project not found.' }, { status: 404 });
    }
    if (session.role === 'project_manager' && !canAccessProject(session, project.project))
      return NextResponse.json({ error: 'Project not found.' }, { status: 404 });

    const progressUpdates = await db.select({
      update: projectProgressUpdates,
      author: { id: users.id, fullName: users.fullName },
    }).from(projectProgressUpdates)
      .leftJoin(users, eq(projectProgressUpdates.createdBy, users.id))
      .where(eq(projectProgressUpdates.projectId, projectId))
      .orderBy(desc(projectProgressUpdates.updateDate), desc(projectProgressUpdates.createdAt));

    if (session.role === 'customer_client') {
      if (project.customer.portalUserId !== session.userId) {
        return NextResponse.json({ error: 'Project not found.' }, { status: 404 });
      }
      return NextResponse.json({
        clientView: true,
        project: {
          id: project.project.id,
          projectCode: project.project.projectCode,
          name: project.project.name,
          description: project.project.description,
          siteLocation: project.project.siteLocation,
          startDate: project.project.startDate,
          expectedCompletionDate: project.project.expectedCompletionDate,
          actualCompletionDate: project.project.actualCompletionDate,
          status: project.project.status,
          progressPercent: project.project.progressPercent,
        },
        customer: { businessName: project.customer.businessName },
        projectManager: project.projectManager,
        progressUpdates,
      });
    }

    if (!AuthService.hasPermission(session.role, 'manage_projects') && !AuthService.hasPermission(session.role, 'approve_expenses')) {
      return NextResponse.json({ error: 'Forbidden: Insufficient privileges.' }, { status: 403 });
    }

    // 1. Budget revisions history
    const budgetRevisions = await db
      .select({
        revision: projectBudgetRevisions,
        approver: {
          id: users.id,
          fullName: users.fullName,
        },
      })
      .from(projectBudgetRevisions)
      .leftJoin(users, eq(projectBudgetRevisions.approvedBy, users.id))
      .where(eq(projectBudgetRevisions.projectId, projectId))
      .orderBy(desc(projectBudgetRevisions.revisionNumber));

    // 2. Project expenses
    const expenses = await db
      .select()
      .from(projectExpenses)
      .where(eq(projectExpenses.projectId, projectId))
      .orderBy(desc(projectExpenses.expenseDate));

    // 3. Project commitments (PO / subcontract)
    const commitments = await db
      .select()
      .from(projectCommitments)
      .where(eq(projectCommitments.projectId, projectId))
      .orderBy(desc(projectCommitments.commitmentDate));

    // 4. Labour allocations
    const labour = await db
      .select({
        allocation: projectLabourAllocations,
        employee: {
          id: employees.id,
          employeeCode: employees.employeeCode,
          firstName: employees.firstName,
          lastName: employees.lastName,
          designation: employees.designation,
        },
      })
      .from(projectLabourAllocations)
      .innerJoin(employees, eq(projectLabourAllocations.employeeId, employees.id))
      .where(eq(projectLabourAllocations.projectId, projectId))
      .orderBy(desc(projectLabourAllocations.allocationDate));

    // 5. Invoices & allocations
    const invs = await db
      .select()
      .from(invoices)
      .where(eq(invoices.projectId, projectId))
      .orderBy(desc(invoices.invoiceDate));

    const invIds = invs.map((i) => i.id);
    let receiptsAllocated: any[] = [];
    if (invIds.length > 0) {
      receiptsAllocated = await db.select().from(invoiceAllocations).where(inArray(invoiceAllocations.invoiceId, invIds));
    }

    // 6. Real-time deterministic financial calculation
    const financials = FinancialCalculatorService.calculateProjectFinancials({
      projectId: project.project.id,
      projectCode: project.project.projectCode,
      projectName: project.project.name,
      approvedBudget: project.project.approvedBudget,
      contractValue: project.project.contractValue,
      estimatedRemainingCost: project.project.estimatedRemainingCost,
      isLabourCostAllocated: project.project.isLabourCostAllocated,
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
        id: l.allocation.id,
        totalLabourCost: l.allocation.totalLabourCost,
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

    return NextResponse.json({
      project: project.project,
      customer: project.customer,
      projectManager: project.projectManager,
      budgetRevisions,
      expenses,
      commitments,
      labourAllocations: labour,
      invoices: invs,
      progressUpdates,
      financials,
    });
  } catch (error: any) {
    console.error('[Project Detail Error]', error);
    return NextResponse.json({ error: 'Failed to retrieve project details.' }, { status: 500 });
  }
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await AuthService.getSession();
    if (!session) return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 });
    if (!AuthService.hasPermission(session.role, 'manage_projects')) {
      return NextResponse.json({ error: 'Only administrators and project managers can publish progress.' }, { status: 403 });
    }
    const { id: projectId } = await params;
    const { progressPercent, summary, milestone, updateDate, status } = await req.json();
    if (session.role === 'project_manager') {
      const [assignedProject] = await db.select().from(projects).where(eq(projects.id, projectId)).limit(1);
      if (!assignedProject || !canAccessProject(session, assignedProject)) return NextResponse.json({ error: 'Project unavailable.' }, { status: 403 });
    }
    const progress = Number(progressPercent);
    if (!Number.isFinite(progress) || progress < 0 || progress > 100 || !summary?.trim()) {
      return NextResponse.json({ error: 'Progress must be between 0 and 100 and a summary is required.' }, { status: 400 });
    }
    const allowedStatuses = ['planning', 'in_progress', 'on_hold', 'completed'];
    const projectStatus = status && allowedStatuses.includes(status) ? status : progress === 100 ? 'completed' : 'in_progress';
    const result = await db.transaction(async (tx) => {
      const [project] = await tx.update(projects).set({
        progressPercent: progress.toFixed(2),
        status: projectStatus,
        actualCompletionDate: projectStatus === 'completed' ? (updateDate || new Date().toISOString().split('T')[0]) : null,
        updatedAt: new Date(),
      }).where(eq(projects.id, projectId)).returning();
      if (!project) return null;
      const [update] = await tx.insert(projectProgressUpdates).values({
        projectId,
        updateDate: updateDate || new Date().toISOString().split('T')[0],
        progressPercent: progress.toFixed(2),
        summary: summary.trim(),
        milestone: milestone?.trim() || null,
        createdBy: session.userId,
      }).returning();
      return { project, update };
    });
    if (!result) return NextResponse.json({ error: 'Project not found.' }, { status: 404 });
    const { project, update } = result;
    await AuditService.log({
      actorId: session.userId,
      actorName: session.fullName,
      action: 'PROJECT_PROGRESS_PUBLISHED',
      entityType: 'project_progress_updates',
      entityId: update.id,
      reason: `Published ${progress.toFixed(2)}% progress for ${project.projectCode}: ${summary.trim()}`,
    });
    return NextResponse.json({ success: true, project, update });
  } catch (error: any) {
    console.error('[Project Progress Error]', error);
    return NextResponse.json({ error: error.message || 'Failed to update project progress.' }, { status: 500 });
  }
}
