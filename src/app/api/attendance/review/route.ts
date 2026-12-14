import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db';
import { attendanceRecords, employees } from '@/db/schema';
import { eq } from 'drizzle-orm';
import { AuthService } from '@/services/auth';
import { AuditService } from '@/services/audit';
import { canAccess } from '@/services/role-access';
import { canAccessEmployee } from '@/services/project-scope';

export async function POST(req: NextRequest) {
  try {
    const session = await AuthService.getSession();
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized: Session required.' }, { status: 401 });
    }

    if (!await canAccess(session, 'attendance', 'update')) {
      return NextResponse.json(
        { error: 'Forbidden: Insufficient privileges to review attendance.' },
        { status: 403 }
      );
    }

    const body = await req.json();
    const { attendanceId, decision, reviewNotes, isCorrection, correctionReason } = body;

    if (!attendanceId || !decision) {
      return NextResponse.json(
        { error: 'Attendance ID and decision (approved/rejected) are required.' },
        { status: 400 }
      );
    }

    if (!reviewNotes && !correctionReason) {
      return NextResponse.json(
        { error: 'Mandatory review notes / correction reason required for audit compliance.' },
        { status: 400 }
      );
    }

    const [existing] = await db
      .select()
      .from(attendanceRecords)
      .where(eq(attendanceRecords.id, attendanceId))
      .limit(1);

    if (!existing) {
      return NextResponse.json({ error: 'Attendance record not found.' }, { status: 404 });
    }
    if (['project_manager', 'supervisor', 'hr_manager'].includes(session.role)) {
      const [target] = await db.select({ assignedSite: employees.assignedSite, assignedProjectId: employees.assignedProjectId }).from(employees).where(eq(employees.id, existing.employeeId)).limit(1);
      if (!target || !await canAccessEmployee(session, target)) return NextResponse.json({ error: 'Attendance record not found.' }, { status: 404 });
    }

    const now = new Date();

    const [updated] = await db
      .update(attendanceRecords)
      .set({
        reviewStatus: decision,
        reviewedBy: session.userId,
        reviewedAt: now,
        reviewNotes: reviewNotes || null,
        isCorrected: isCorrection ? true : existing.isCorrected,
        correctedBy: isCorrection ? session.userId : existing.correctedBy,
        correctionReason: correctionReason || existing.correctionReason,
        updatedAt: now,
      })
      .where(eq(attendanceRecords.id, attendanceId))
      .returning();

    await AuditService.log({
      actorId: session.userId,
      actorName: session.fullName,
      action: isCorrection ? 'ATTENDANCE_CORRECTION' : 'ATTENDANCE_REVIEW_DECISION',
      entityType: 'attendance_records',
      entityId: attendanceId,
      oldValues: { reviewStatus: existing.reviewStatus, isCorrected: existing.isCorrected },
      newValues: { reviewStatus: decision, isCorrected: updated.isCorrected },
      reason: reviewNotes || correctionReason || 'Supervisor review decision recorded',
    });

    return NextResponse.json({
      success: true,
      message: `Attendance ${decision} successfully by supervisor.`,
      record: updated,
    });
  } catch (error: any) {
    console.error('[Attendance Review Error]', error);
    return NextResponse.json(
      { error: error.message || 'Failed to update attendance review status.' },
      { status: 500 }
    );
  }
}
