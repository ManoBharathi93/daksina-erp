import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db';
import { leaveRequests, leaveAllocations, employees } from '@/db/schema';
import { eq, and } from 'drizzle-orm';
import { AuthService } from '@/services/auth';
import { AuditService } from '@/services/audit';
import { Decimal } from 'decimal.js';
import { canAccessEmployee } from '@/services/project-scope';

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await AuthService.getSession();
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized: Session required.' }, { status: 401 });
    }

    if (!AuthService.hasPermission(session.role, 'approve_leave')) {
      return NextResponse.json({ error: 'Forbidden: Insufficient privileges to approve leave.' }, { status: 403 });
    }

    const { id: requestId } = await params;
    const body = await req.json();
    const { action, reason } = body; // action: 'approved' | 'rejected'

    if (!action || !['approved', 'rejected'].includes(action)) {
      return NextResponse.json({ error: 'Valid action (approved/rejected) is required.' }, { status: 400 });
    }

    const [request] = await db
      .select()
      .from(leaveRequests)
      .where(eq(leaveRequests.id, requestId))
      .limit(1);

    if (!request) {
      return NextResponse.json({ error: 'Leave request not found.' }, { status: 404 });
    }
    if (session.role === 'project_manager') {
      const [employee] = await db.select({ assignedProjectId: employees.assignedProjectId, assignedSite: employees.assignedSite }).from(employees).where(eq(employees.id, request.employeeId)).limit(1);
      if (!employee || !await canAccessEmployee(session, employee)) return NextResponse.json({ error: 'Leave request not found.' }, { status: 404 });
    }

    if (request.status !== 'pending') {
      return NextResponse.json(
        { error: `Cannot process leave request. Current status is already "${request.status}".` },
        { status: 400 }
      );
    }

    // Separation of Duties: Approver cannot approve their own leave request
    if (session.employeeId && session.employeeId === request.employeeId) {
      return NextResponse.json(
        { error: 'Separation of duties violation: You cannot approve or reject your own leave request.' },
        { status: 403 }
      );
    }

    const now = new Date();

    if (action === 'approved') {
      // Deduct from allocation if available
      const currentYear = new Date(request.startDate).getFullYear();
      const [alloc] = await db
        .select()
        .from(leaveAllocations)
        .where(
          and(
            eq(leaveAllocations.employeeId, request.employeeId),
            eq(leaveAllocations.leaveTypeId, request.leaveTypeId),
            eq(leaveAllocations.year, currentYear)
          )
        )
        .limit(1);

      if (alloc) {
        const used = new Decimal(alloc.usedDays).plus(new Decimal(request.totalDays));
        const balance = new Decimal(alloc.balanceDays).minus(new Decimal(request.totalDays));

        await db
          .update(leaveAllocations)
          .set({
            usedDays: used.toFixed(2),
            balanceDays: balance.toFixed(2),
            updatedAt: now,
          })
          .where(eq(leaveAllocations.id, alloc.id));
      }

      await db
        .update(leaveRequests)
        .set({
          status: 'approved',
          approvedBy: session.userId,
          approvedAt: now,
          updatedAt: now,
        })
        .where(eq(leaveRequests.id, requestId));
    } else {
      // Rejection
      if (!reason) {
        return NextResponse.json({ error: 'Mandatory reason required for leave rejection.' }, { status: 400 });
      }

      await db
        .update(leaveRequests)
        .set({
          status: 'rejected',
          rejectionReason: reason,
          updatedAt: now,
        })
        .where(eq(leaveRequests.id, requestId));
    }

    await AuditService.log({
      actorId: session.userId,
      actorName: session.fullName,
      action: action === 'approved' ? 'LEAVE_APPROVED' : 'LEAVE_REJECTED',
      entityType: 'leave_requests',
      entityId: requestId,
      reason: reason || `Leave request ${action} by supervisor`,
    });

    return NextResponse.json({
      success: true,
      message: `Leave request has been ${action}.`,
    });
  } catch (error: any) {
    console.error('[Leave Action Error]', error);
    return NextResponse.json({ error: error.message || 'Failed to process leave request.' }, { status: 500 });
  }
}
