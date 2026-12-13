import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '@/db';
import { attendanceRecords, employees } from '@/db/schema';
import { AuthService } from '@/services/auth';
import { getStorageProvider } from '@/services/storage';
import { canAccess } from '@/services/role-access';
import { canAccessEmployee } from '@/services/project-scope';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await AuthService.getSession();
  if (!session) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });
  if (!await canAccess(session, 'attendance', 'read')) {
    return NextResponse.json({ error: 'Attendance read access required.' }, { status: 403 });
  }

  const { id } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    return NextResponse.json({ error: 'Photo not found.' }, { status: 404 });
  }
  const [record] = await db.select({ photoStorageKey: attendanceRecords.photoStorageKey, employeeId: employees.id, assignedSite: employees.assignedSite, assignedProjectId: employees.assignedProjectId })
    .from(attendanceRecords).innerJoin(employees, eq(attendanceRecords.employeeId, employees.id)).where(eq(attendanceRecords.id, id)).limit(1);
  if (!record) return NextResponse.json({ error: 'Photo not found.' }, { status: 404 });
  if (!await canAccessEmployee(session, record)) return NextResponse.json({ error: 'Photo not found.' }, { status: 404 });

  try {
    const storage = getStorageProvider();
    if (!(await storage.exists(record.photoStorageKey))) {
      return NextResponse.json({ error: 'Photo is no longer available in storage.' }, { status: 404 });
    }
    const { buffer } = await storage.readFile(record.photoStorageKey);
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        'Content-Type': 'image/jpeg',
        'Content-Disposition': 'inline',
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error) {
    console.error('[Attendance Photo GET]', error);
    return NextResponse.json({ error: 'Could not load attendance photo.' }, { status: 500 });
  }
}
