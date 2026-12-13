import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db';
import { projects, projectBudgetRevisions } from '@/db/schema';
import { eq, desc } from 'drizzle-orm';
import { AuthService } from '@/services/auth';
import { AuditService } from '@/services/audit';
import { Decimal } from 'decimal.js';
import { canAccessProject } from '@/services/daily-report-access';

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await AuthService.getSession();
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized: Session required.' }, { status: 401 });
    }

    if (!AuthService.hasPermission(session.role, 'revise_budget')) {
      return NextResponse.json({ error: 'Forbidden: Insufficient privileges to revise project budget.' }, { status: 403 });
    }

    const { id: projectId } = await params;
    const body = await req.json();
    const { revisedBudget, revisionReason } = body;

    if (!revisedBudget || !revisionReason) {
      return NextResponse.json(
        { error: 'Revised budget amount and mandatory revision reason are required.' },
        { status: 400 }
      );
    }

    const newBudgetDec = new Decimal(revisedBudget);
    if (newBudgetDec.lessThan(0)) {
      return NextResponse.json({ error: 'Revised budget cannot be negative.' }, { status: 400 });
    }

    const [project] = await db.select().from(projects).where(eq(projects.id, projectId)).limit(1);
    if (!project) {
      return NextResponse.json({ error: 'Project not found.' }, { status: 404 });
    }
    if (!canAccessProject(session, project)) {
      return NextResponse.json({ error: 'Project not found.' }, { status: 404 });
    }

    // Determine next revision number
    const [latestRevision] = await db
      .select()
      .from(projectBudgetRevisions)
      .where(eq(projectBudgetRevisions.projectId, projectId))
      .orderBy(desc(projectBudgetRevisions.revisionNumber))
      .limit(1);

    const nextRevisionNum = (latestRevision?.revisionNumber || 0) + 1;
    const previousBudget = project.approvedBudget;

    // 1. Record immutable budget revision history record
    const [revision] = await db
      .insert(projectBudgetRevisions)
      .values({
        projectId,
        revisionNumber: nextRevisionNum,
        previousBudget,
        revisedBudget: newBudgetDec.toFixed(2),
        revisionReason,
        approvedBy: session.userId,
      })
      .returning();

    // 2. Update current approved budget on project
    await db
      .update(projects)
      .set({
        approvedBudget: newBudgetDec.toFixed(2),
        updatedAt: new Date(),
      })
      .where(eq(projects.id, projectId));

    await AuditService.log({
      actorId: session.userId,
      actorName: session.fullName,
      action: 'PROJECT_BUDGET_REVISED',
      entityType: 'project_budget_revisions',
      entityId: revision.id,
      oldValues: { approvedBudget: previousBudget },
      newValues: { approvedBudget: newBudgetDec.toFixed(2) },
      reason: revisionReason,
    });

    return NextResponse.json({
      success: true,
      message: `Project budget revised to ₹${newBudgetDec.toFixed(2)} (Revision #${nextRevisionNum}).`,
      revision,
    });
  } catch (error: any) {
    console.error('[Budget Revision Error]', error);
    return NextResponse.json({ error: error.message || 'Failed to revise project budget.' }, { status: 500 });
  }
}
