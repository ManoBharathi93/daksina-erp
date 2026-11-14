import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db';
import { payrollPeriods } from '@/db/schema';
import { eq } from 'drizzle-orm';
import { AuthService } from '@/services/auth';
import { AuditService } from '@/services/audit';
import { PayrollCalculatorService } from '@/services/payroll-calculator';

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await AuthService.getSession();
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized: Session required.' }, { status: 401 });
    }

    const { id: periodId } = await params;
    const body = await req.json();
    const { targetState, reason } = body;

    if (!targetState) {
      return NextResponse.json({ error: 'Target state is required.' }, { status: 400 });
    }

    const [period] = await db
      .select()
      .from(payrollPeriods)
      .where(eq(payrollPeriods.id, periodId))
      .limit(1);

    if (!period) {
      return NextResponse.json({ error: 'Payroll period not found.' }, { status: 404 });
    }

    // Validate state machine rule
    const transitionCheck = PayrollCalculatorService.isValidStateTransition(period.status, targetState);
    if (!transitionCheck.valid) {
      return NextResponse.json({ error: transitionCheck.error }, { status: 400 });
    }

    // Role permission check per transition
    if (targetState === 'reviewed' || targetState === 'calculated' || targetState === 'draft') {
      if (!AuthService.hasPermission(session.role, 'calculate_payroll')) {
        return NextResponse.json({ error: 'Forbidden: Insufficient privileges to prepare or review payroll.' }, { status: 403 });
      }
      if (period.status === 'closed' && (session.role !== 'owner_admin' || !reason?.trim())) {
        return NextResponse.json({ error: 'Only the owner/admin can reopen closed payroll with a written reason.' }, { status: 403 });
      }
    } else if (targetState === 'approved') {
      if (!AuthService.hasPermission(session.role, 'approve_payroll')) {
        return NextResponse.json({ error: 'Forbidden: Insufficient privileges to approve payroll.' }, { status: 403 });
      }
    } else if (targetState === 'paid') {
      if (!AuthService.hasPermission(session.role, 'pay_salary')) {
        return NextResponse.json({ error: 'Forbidden: Insufficient privileges to settle payroll.' }, { status: 403 });
      }
      if (Number(period.outstandingTotal) > 0) {
        return NextResponse.json({ error: 'Payroll cannot be marked paid while salary remains outstanding.' }, { status: 400 });
      }
    } else if (targetState === 'closed') {
      if (!AuthService.hasPermission(session.role, 'close_payroll')) {
        return NextResponse.json({ error: 'Forbidden: Insufficient privileges to close payroll.' }, { status: 403 });
      }
      if (Number(period.outstandingTotal) > 0) {
        return NextResponse.json({ error: 'Payroll cannot be closed while salary remains outstanding.' }, { status: 400 });
      }
    }

    const now = new Date();
    const updatePayload: any = {
      status: targetState,
      updatedAt: now,
    };

    if (targetState === 'reviewed') {
      updatePayload.reviewedBy = session.userId;
      updatePayload.reviewedAt = now;
    } else if (targetState === 'approved') {
      updatePayload.approvedBy = session.userId;
      updatePayload.approvedAt = now;
    } else if (targetState === 'closed') {
      updatePayload.closedBy = session.userId;
      updatePayload.closedAt = now;
    }

    await db.update(payrollPeriods).set(updatePayload).where(eq(payrollPeriods.id, periodId));

    await AuditService.log({
      actorId: session.userId,
      actorName: session.fullName,
      action: `PAYROLL_STATE_TRANSITION_${targetState.toUpperCase()}`,
      entityType: 'payroll_periods',
      entityId: periodId,
      oldValues: { status: period.status },
      newValues: { status: targetState },
      reason: reason || `Transitioned payroll period from "${period.status}" to "${targetState}"`,
    });

    return NextResponse.json({
      success: true,
      message: `Payroll state transitioned to "${targetState}".`,
      status: targetState,
    });
  } catch (error: any) {
    console.error('[Payroll Transition Error]', error);
    return NextResponse.json({ error: error.message || 'Failed to transition payroll state.' }, { status: 500 });
  }
}
