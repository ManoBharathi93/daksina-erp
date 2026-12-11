import { NextResponse } from 'next/server';
import { AuthService } from '@/services/auth';
import { roleAccess } from '@/services/role-access';

export async function GET() {
  const session = await AuthService.getSession();
  if (!session) {
    return NextResponse.json({ authenticated: false }, { status: 401 });
  }

  return NextResponse.json({
    authenticated: true,
    user: { ...session, access: {
      attendance: await roleAccess(session.role, 'attendance'),
      daily_reports: await roleAccess(session.role, 'daily_reports'),
      project_tasks: await roleAccess(session.role, 'project_tasks'),
      daily_expenses: await roleAccess(session.role, 'daily_expenses'),
    } },
  });
}
