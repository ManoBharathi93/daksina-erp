import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db';
import { attendanceRecords, employees, projects } from '@/db/schema';
import { eq, desc, and, inArray, or, isNull } from 'drizzle-orm';
import { AuthService } from '@/services/auth';
import { canAccess } from '@/services/role-access';
import { canAccessProject } from '@/services/daily-report-access';

export async function GET(req: NextRequest) {
  try {
    const session = await AuthService.getSession();
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized: Session required.' }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const dateParam = searchParams.get('date');
    const reviewStatusParam = searchParams.get('status');
    const requestedPage = Number(searchParams.get('page') || 0);
    const page = Number.isSafeInteger(requestedPage) && requestedPage >= 0 ? Math.min(requestedPage, 10000) : 0;

    let query = db
      .select({
        record: attendanceRecords,
        employee: {
          id: employees.id,
          employeeCode: employees.employeeCode,
          firstName: employees.firstName,
          lastName: employees.lastName,
          department: employees.department,
          assignedSite: employees.assignedSite,
        },
      })
      .from(attendanceRecords)
      .innerJoin(employees, eq(attendanceRecords.employeeId, employees.id))
      .$dynamic();

    // Frontline employees can ONLY view their own records
    if (!await canAccess(session, 'attendance', 'read')) {
      if (!session.employeeId) {
        return NextResponse.json({ error: 'Forbidden: Attendance records are restricted.' }, { status: 403 });
      }
      query = query.where(eq(attendanceRecords.employeeId, session.employeeId));
    } else {
      // Supervisors, HR, Admins can filter
      const conditions: any[] = [];
      if (dateParam) {
        conditions.push(eq(attendanceRecords.attendanceDate, dateParam));
      }
      if (reviewStatusParam) {
        conditions.push(eq(attendanceRecords.reviewStatus, reviewStatusParam));
      }
      if (session.role === 'project_manager') {
        const visible = (await db.select().from(projects)).filter(p => canAccessProject(session, p));
        const ids = visible.map(p => p.id);
        const sites = [...new Set(visible.map(p => p.siteLocation))];
        if (!ids.length) return NextResponse.json({ records: [], hasMore: false });
        conditions.push(or(inArray(employees.assignedProjectId, ids), and(isNull(employees.assignedProjectId), inArray(employees.assignedSite, sites))));
      }
      if (session.role === 'supervisor') {
        const visible = (await db.select().from(projects)).filter(p => canAccessProject(session, p));
        const ids = visible.map(p => p.id);
        const sites = [...new Set(visible.map(p => p.siteLocation))];
        if (!ids.length) return NextResponse.json({ records: [], hasMore: false });
        conditions.push(or(inArray(employees.assignedProjectId, ids), inArray(employees.assignedSite, sites)));
      }
      if (session.role === 'hr_manager' && session.assignedSite && session.assignedSite.trim().toLowerCase() !== 'overall') {
        conditions.push(eq(employees.assignedSite, session.assignedSite));
      }
      if (conditions.length > 0) {
        query = query.where(and(...conditions));
      }
    }

    const rows = await query.orderBy(desc(attendanceRecords.createdAt), desc(attendanceRecords.id)).limit(101).offset(page * 100);

    return NextResponse.json({ records: rows.slice(0, 100), hasMore: rows.length > 100 });
  } catch (error: any) {
    console.error('[Attendance List Error]', error);
    return NextResponse.json({ error: 'Failed to retrieve attendance list.' }, { status: 500 });
  }
}
