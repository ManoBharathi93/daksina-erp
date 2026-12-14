import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { TrialStorageLimitError } from '@/services/postgres-storage';
import { db } from '@/db';
import { attendanceRecords, employees, shifts } from '@/db/schema';
import { eq, and } from 'drizzle-orm';
import { AuthService } from '@/services/auth';
import { getStorageProvider, validateUploadedFile } from '@/services/storage';
import { ExifService } from '@/services/exif-service';
import { AuditService } from '@/services/audit';
import { attendanceReviewDecision } from '@/services/attendance-policy';
import { canAccess } from '@/services/role-access';
import { canAccessEmployee } from '@/services/project-scope';

export async function POST(req: NextRequest) {
  try {
    const session = await AuthService.getSession();
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized: Session required.' }, { status: 401 });
    }
    if (session.role !== 'employee' && !await canAccess(session, 'attendance', 'create')) {
      return NextResponse.json({ error: 'Forbidden: Attendance access is not permitted.' }, { status: 403 });
    }

    let formData: FormData;
    try {
      formData = await req.formData();
    } catch {
      return NextResponse.json({ error: 'A valid multipart attendance form is required.' }, { status: 400 });
    }
    const photoFile = formData.get('photo') as File | null;
    const captureMethod = formData.get('captureMethod') as string | null;
    const checkType = (formData.get('checkType') as string) || 'in';
    const clientDate = formData.get('date') as string;

    if (!photoFile) {
      return NextResponse.json({ error: 'Attendance photograph is required.' }, { status: 400 });
    }

    if (captureMethod !== 'live_camera') {
      return NextResponse.json(
        { error: 'Attendance photos must be captured live with the camera.' },
        { status: 400 }
      );
    }

    // Determine target employee: frontline employees can ONLY mark for themselves
    let employeeId = session.employeeId;
    let requestedEmployeeId: string | null = null;
    if (session.role !== 'employee' && session.role !== 'customer_client' && await canAccess(session, 'attendance', 'create')) {
      const requestedEmpId = formData.get('employeeId') as string;
      if (requestedEmpId) {
        requestedEmployeeId = requestedEmpId;
        employeeId = requestedEmpId;
      }
    }

    if (!employeeId) {
      return NextResponse.json(
        { error: 'No associated employee profile found for this user.' },
        { status: 400 }
      );
    }

    // 1. Target employee details
    const [emp] = await db
      .select()
      .from(employees)
      .where(eq(employees.id, employeeId))
      .limit(1);

    if (!emp) {
      return NextResponse.json({ error: 'Employee not found.' }, { status: 404 });
    }
    if (['project_manager', 'supervisor', 'hr_manager'].includes(session.role)) {
      if (!await canAccessEmployee(session, emp)) return NextResponse.json({ error: 'Employee unavailable.' }, { status: 403 });
    }

    const serverNow = new Date();
    const attendanceDate = clientDate || serverNow.toISOString().split('T')[0];

    // 2. Transactional duplicate check: Prevent duplicate check-in/out for same date
    const [existing] = await db
      .select()
      .from(attendanceRecords)
      .where(
        and(
          eq(attendanceRecords.employeeId, employeeId),
          eq(attendanceRecords.attendanceDate, attendanceDate),
          eq(attendanceRecords.checkType, checkType)
        )
      )
      .limit(1);

    if (existing) {
      return NextResponse.json(
        {
          error: `Duplicate entry: Attendance ${checkType.toUpperCase()} already marked for ${emp.firstName} ${emp.lastName} on ${attendanceDate}.`,
        },
        { status: 409 }
      );
    }

    // 3. Read image buffer & validate magic bytes
    const arrayBuffer = await photoFile.arrayBuffer();
    const imageBuffer = Buffer.from(arrayBuffer);

    const validation = validateUploadedFile(imageBuffer, photoFile.type, photoFile.name);
    if (!validation.valid) {
      return NextResponse.json({ error: validation.error }, { status: 400 });
    }

    // 4. Honest EXIF metadata parsing
    const diffThreshold = parseInt(process.env.ATTENDANCE_DIFF_THRESHOLD_MINUTES || '15', 10);
    const exifAnalysis = await ExifService.analyzeAttendancePhoto(
      imageBuffer,
      serverNow,
      diffThreshold
    );

    // 5. Store safe display copy in private storage
    const storage = getStorageProvider();
    const storageKey = `attendance/${attendanceDate}/${employeeId}_${checkType}_${crypto.randomBytes(8).toString('hex')}.jpg`;
    
    // Create sanitized display copy with GPS / personal metadata stripped
    const safeDisplayBuffer = await ExifService.createSafeDisplayCopy(imageBuffer);
    const savedMetadata = await storage.saveFile(storageKey, safeDisplayBuffer, 'image/jpeg');

    // 6. Default review status:
    // If flagged by EXIF service (e.g. missing metadata or >15m diff) -> 'flagged' for review
    // Otherwise -> 'auto_approved'
    const reviewDecision = attendanceReviewDecision({
      actorRole: session.role,
      actorEmployeeId: session.employeeId,
      targetEmployeeId: employeeId,
      employeeWasExplicitlySelected: Boolean(requestedEmployeeId),
      metadataFlagged: exifAnalysis.isFlaggedForReview,
    });
    const isTrustedSupervisorEntry = reviewDecision.supervisorApproved;
    const reviewStatus = reviewDecision.reviewStatus;

    // 5-year retention date calculation
    const retentionDate = new Date();
    retentionDate.setFullYear(retentionDate.getFullYear() + 5);

    // 7. Insert attendance record
    const [record] = await db
      .insert(attendanceRecords)
      .values({
        employeeId,
        attendanceDate,
        checkType,
        serverReceivedAt: serverNow,
        exifCaptureTime: exifAnalysis.exifCaptureTime,
        captureTimezoneStatus: exifAnalysis.captureTimezoneStatus,
        timestampDifferenceSeconds: exifAnalysis.timestampDifferenceSeconds,
        photoStorageKey: storageKey,
        photoSha256: savedMetadata.sha256,
        metadataStatus: exifAnalysis.metadataStatus,
        reviewStatus,
        flagReason: exifAnalysis.flagReason,
        reviewedBy: isTrustedSupervisorEntry ? session.userId : null,
        reviewedAt: isTrustedSupervisorEntry ? serverNow : null,
        reviewNotes: isTrustedSupervisorEntry
          ? `Attendance captured and approved by ${session.fullName} (${session.role}).`
          : null,
        retentionUntil: retentionDate.toISOString().split('T')[0],
      })
      .returning();

    await AuditService.log({
      actorId: session.userId,
      actorName: session.fullName,
      action: isTrustedSupervisorEntry ? 'SUPERVISOR_ATTENDANCE_MARKED' : 'ATTENDANCE_MARKED',
      entityType: 'attendance_records',
      entityId: record.id,
      reason: isTrustedSupervisorEntry
        ? `Supervisor captured and approved attendance ${checkType.toUpperCase()} for ${emp.employeeCode}. Metadata status: ${exifAnalysis.metadataStatus}.`
        : `Marked attendance ${checkType.toUpperCase()} for ${emp.employeeCode}. Status: ${reviewStatus}`,
    });

    return NextResponse.json({
      success: true,
      record: {
        id: record.id,
        attendanceDate: record.attendanceDate,
        checkType: record.checkType,
        serverReceivedAt: record.serverReceivedAt,
        exifCaptureTime: record.exifCaptureTime,
        reviewStatus: record.reviewStatus,
        flagReason: record.flagReason,
        metadataStatus: record.metadataStatus,
      },
      message: isTrustedSupervisorEntry
        ? `Attendance recorded and supervisor-approved at ${serverNow.toLocaleTimeString()} UTC.`
        : exifAnalysis.isFlaggedForReview
        ? `Attendance recorded. Note: ${exifAnalysis.flagReason} Entry has been submitted for supervisor review.`
        : `Attendance marked successfully at ${serverNow.toLocaleTimeString()} UTC.`,
    });
  } catch (error: any) {
    if (error instanceof TrialStorageLimitError) return NextResponse.json({ error: error.message }, { status: 507 });
    console.error('[Attendance Mark API Error]', error);
    return NextResponse.json(
      { error: error.message || 'Failed to record attendance.' },
      { status: 500 }
    );
  }
}
