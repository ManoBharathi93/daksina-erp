import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db';
import { leaveRequests, leaveTypes, leaveAllocations, employees, projects } from '@/db/schema';
import { eq, desc, and, or, lte, gte, inArray, isNull } from 'drizzle-orm';
import { AuthService } from '@/services/auth';
import { AuditService } from '@/services/audit';
import { RetentionService } from '@/services/retention';
import { Decimal } from 'decimal.js';
import { canAccessProject } from '@/services/daily-report-access';

export async function GET() {
  try {
    const session = await AuthService.getSession();
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized: Session required.' }, { status: 401 });
    }

    const allTypes = await db.select().from(leaveTypes).where(eq(leaveTypes.isActive, true));

    let query = db
      .select({
        request: leaveRequests,
        leaveType: {
          id: leaveTypes.id,
          code: leaveTypes.code,
          name: leaveTypes.name,
          isPaid: leaveTypes.isPaid,
        },
        employee: {
          id: employees.id,
          employeeCode: employees.employeeCode,
          firstName: employees.firstName,
          lastName: employees.lastName,
          department: employees.department,
        },
      })
      .from(leaveRequests)
      .innerJoin(leaveTypes, eq(leaveRequests.leaveTypeId, leaveTypes.id))
      .innerJoin(employees, eq(leaveRequests.employeeId, employees.id))
      .$dynamic();

    // Frontline employee can only see their own requests
    if (session.role === 'project_manager') {
      const visible = (await db.select().from(projects)).filter(p => canAccessProject(session, p));
      if (!visible.length) return NextResponse.json({ requests: [], leaveTypes: allTypes, allocations: [] });
      query = query.where(or(inArray(employees.assignedProjectId, visible.map(p => p.id)), and(isNull(employees.assignedProjectId), inArray(employees.assignedSite, [...new Set(visible.map(p => p.siteLocation))]))));
    } else if (!AuthService.hasPermission(session.role, 'approve_leave')) {
      if (!session.employeeId) {
        return NextResponse.json({ error: 'Forbidden: Leave records are restricted.' }, { status: 403 });
      }
      query = query.where(eq(leaveRequests.employeeId, session.employeeId));
    }

    const requests = await query.orderBy(desc(leaveRequests.createdAt)).limit(100);

    let myAllocations: any[] = [];
    if (session.employeeId) {
      myAllocations = await db
        .select({
          allocation: leaveAllocations,
          leaveType: leaveTypes,
        })
        .from(leaveAllocations)
        .innerJoin(leaveTypes, eq(leaveAllocations.leaveTypeId, leaveTypes.id))
        .where(eq(leaveAllocations.employeeId, session.employeeId));
    }

    return NextResponse.json({ requests, leaveTypes: allTypes, allocations: myAllocations });
  } catch (error: any) {
    console.error('[Leave GET Error]', error);
    return NextResponse.json({ error: 'Failed to retrieve leave information.' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await AuthService.getSession();
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized: Session required.' }, { status: 401 });
    }

    const body = await req.json();
    const { leaveTypeId, customType, startDate, endDate, isHalfDay, halfDaySession, reason } = body;

    if (!leaveTypeId || !startDate || !endDate || !reason) {
      return NextResponse.json(
        { error: 'Leave type, start date, end date, and reason are required.' },
        { status: 400 }
      );
    }
    const [selectedType] = await db.select().from(leaveTypes).where(and(eq(leaveTypes.id, leaveTypeId), eq(leaveTypes.isActive, true))).limit(1);
    if (!selectedType) return NextResponse.json({ error: 'Choose an available leave type.' }, { status: 400 });
    const cleanCustomType = typeof customType === 'string' ? customType.trim() : '';
    if (selectedType.code === 'CUSTOM' && (cleanCustomType.length < 2 || cleanCustomType.length > 100))
      return NextResponse.json({ error: 'Enter a custom leave type (2–100 characters).' }, { status: 400 });

    const employeeId = session.employeeId;
    if (!employeeId) {
      return NextResponse.json({ error: 'No employee record linked to user profile.' }, { status: 400 });
    }

    const start = new Date(startDate);
    const end = new Date(endDate);

    if (end < start) {
      return NextResponse.json({ error: 'End date cannot be earlier than start date.' }, { status: 400 });
    }

    // 1. Transactional overlap prevention: check existing active requests for overlapping dates
    const overlaps = await db
      .select()
      .from(leaveRequests)
      .where(
        and(
          eq(leaveRequests.employeeId, employeeId),
          or(eq(leaveRequests.status, 'pending'), eq(leaveRequests.status, 'approved')),
          lte(leaveRequests.startDate, endDate),
          gte(leaveRequests.endDate, startDate)
        )
      );

    if (overlaps.length > 0) {
      return NextResponse.json(
        { error: 'Overlapping leave request already exists for the selected date range.' },
        { status: 409 }
      );
    }

    // 2. Compute total days
    let totalDays: Decimal;
    if (isHalfDay) {
      totalDays = new Decimal('0.50');
    } else {
      const diffMs = end.getTime() - start.getTime();
      const dayCount = Math.floor(diffMs / (1000 * 60 * 60 * 24)) + 1;
      totalDays = new Decimal(dayCount);
    }

    const retentionDate = RetentionService.calculateRetentionDate(5);

    const [newRequest] = await db
      .insert(leaveRequests)
      .values({
        employeeId,
        leaveTypeId,
        customType: selectedType.code === 'CUSTOM' ? cleanCustomType : null,
        startDate,
        endDate,
        isHalfDay: !!isHalfDay,
        halfDaySession: isHalfDay ? halfDaySession || 'first_half' : null,
        totalDays: totalDays.toFixed(2),
        reason,
        status: 'pending',
        retentionUntil: retentionDate,
      })
      .returning();

    await AuditService.log({
      actorId: session.userId,
      actorName: session.fullName,
      action: 'LEAVE_REQUESTED',
      entityType: 'leave_requests',
      entityId: newRequest.id,
      reason: `Submitted leave request for ${totalDays.toFixed(2)} days (${startDate} to ${endDate})`,
    });

    return NextResponse.json({
      success: true,
      message: 'Leave request submitted for supervisor approval.',
      request: newRequest,
    });
  } catch (error: any) {
    console.error('[Leave Request Error]', error);
    return NextResponse.json({ error: error.message || 'Failed to submit leave request.' }, { status: 500 });
  }
}
