import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db';
import { projects, customers, users, projectExpenses, projectCommitments, projectLabourAllocations, invoices, invoiceAllocations } from '@/db/schema';
import { eq, desc, sql, inArray } from 'drizzle-orm';
import { AuthService } from '@/services/auth';
import { AuditService } from '@/services/audit';
import { RetentionService } from '@/services/retention';
import { FinancialCalculatorService } from '@/services/financial-calculator';
import { canAccessProject } from '@/services/daily-report-access';

export async function GET() {
  try {
    const session = await AuthService.getSession();
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized: Session required.' }, { status: 401 });
    }

    const allProjects = await db
      .select({
        project: projects,
        customer: {
          id: customers.id,
          customerCode: customers.customerCode,
          businessName: customers.businessName,
          portalUserId: customers.portalUserId,
        },
        projectManager: {
          id: users.id,
          fullName: users.fullName,
        },
      })
      .from(projects)
      .innerJoin(customers, eq(projects.customerId, customers.id))
      .leftJoin(users, eq(projects.projectManagerId, users.id))
      .orderBy(desc(projects.createdAt));

    let targetProjects = allProjects;
    if (session.role === 'customer_client') {
      targetProjects = allProjects.filter((p) => p.customer.portalUserId === session.userId);
      return NextResponse.json({
        projects: targetProjects.map(({ project, customer, projectManager }) => ({
          id: project.id,
          projectCode: project.projectCode,
          name: project.name,
          description: project.description,
          siteLocation: project.siteLocation,
          startDate: project.startDate,
          expectedCompletionDate: project.expectedCompletionDate,
          actualCompletionDate: project.actualCompletionDate,
          status: project.status,
          progressPercent: project.progressPercent,
          customer: { id: customer.id, customerCode: customer.customerCode, businessName: customer.businessName },
          projectManager,
        })),
      });
    }
    if (session.role === 'project_manager') {
      targetProjects = allProjects.filter(({ project }) => canAccessProject(session, project));
    }
    if (!AuthService.hasPermission(session.role, 'manage_projects') && !AuthService.hasPermission(session.role, 'approve_expenses')) {
      return NextResponse.json({ error: 'Forbidden: Insufficient privileges.' }, { status: 403 });
    }

    // Calculate reproducible financial metrics for each project using FinancialCalculatorService
    const computedProjects = [];

    for (const { project: p, customer, projectManager } of targetProjects) {
      const expenses = await db.select().from(projectExpenses).where(eq(projectExpenses.projectId, p.id));
      const commitments = await db.select().from(projectCommitments).where(eq(projectCommitments.projectId, p.id));
      const labour = await db.select().from(projectLabourAllocations).where(eq(projectLabourAllocations.projectId, p.id));
      const invs = await db.select().from(invoices).where(eq(invoices.projectId, p.id));

      const invIds = invs.map((i) => i.id);
      let receiptsAllocated: any[] = [];
      if (invIds.length > 0) {
        receiptsAllocated = await db.select().from(invoiceAllocations).where(inArray(invoiceAllocations.invoiceId, invIds));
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

      computedProjects.push({
        ...p,
        customer,
        projectManager,
        financials: finMetrics,
      });
    }

    return NextResponse.json({ projects: computedProjects });
  } catch (error: any) {
    console.error('[Project GET Error]', error);
    return NextResponse.json({ error: 'Failed to retrieve projects.' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await AuthService.getSession();
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized: Session required.' }, { status: 401 });
    }

    if (session.role !== 'owner_admin') {
      return NextResponse.json({ error: 'Forbidden: Insufficient privileges.' }, { status: 403 });
    }

    const body = await req.json();
    const {
      name,
      customerId,
      description,
      siteLocation,
      projectManagerId,
      startDate,
      expectedCompletionDate,
      approvedBudget,
      contractValue,
    } = body;

    if (!name || !customerId || !siteLocation || !startDate || !expectedCompletionDate) {
      return NextResponse.json(
        { error: 'Project name, customer, site location, start date, and completion date are required.' },
        { status: 400 }
      );
    }

    // Auto-generate project code (e.g. PRJ-2026-004)
    const currentYear = new Date().getFullYear();
    const countResult = await db.select({ count: sql<number>`count(*)` }).from(projects);
    const nextNum = (countResult[0]?.count || 0) + 1;
    const projectCode = `PRJ-${currentYear}-${String(nextNum).padStart(3, '0')}`;

    const retentionDate = RetentionService.calculateRetentionDate(8);

    const [newProject] = await db
      .insert(projects)
      .values({
        projectCode,
        name,
        customerId,
        description: description || null,
        siteLocation,
        projectManagerId: projectManagerId || session.userId,
        startDate,
        expectedCompletionDate,
        approvedBudget: approvedBudget || '0.00',
        contractValue: contractValue || '0.00',
        estimatedRemainingCost: approvedBudget || '0.00',
        status: 'in_progress',
        retentionUntil: retentionDate,
      })
      .returning();

    await AuditService.log({
      actorId: session.userId,
      actorName: session.fullName,
      action: 'PROJECT_CREATED',
      entityType: 'projects',
      entityId: newProject.id,
      reason: `Created industrial project "${name}" (${projectCode}) with approved budget ₹${approvedBudget || '0.00'}`,
    });

    return NextResponse.json({
      success: true,
      message: `Project ${projectCode} created successfully.`,
      project: newProject,
    });
  } catch (error: any) {
    console.error('[Project Create Error]', error);
    return NextResponse.json({ error: error.message || 'Failed to create project.' }, { status: 500 });
  }
}
