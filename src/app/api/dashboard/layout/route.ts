import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '@/db';
import { dashboardLayouts, auditLogs } from '@/db/schema';
import { AuthService } from '@/services/auth';
import { defaultDashboardWidgets, parseDashboardWidgets } from '@/services/dashboard-layout';

export async function GET() {
  const session = await AuthService.getSession();
  if (!session || session.role !== 'owner_admin') return NextResponse.json({ error: 'Administrator access required.' }, { status: session ? 403 : 401 });
  const [saved] = await db.select().from(dashboardLayouts).where(eq(dashboardLayouts.userId, session.userId)).limit(1);
  const widgets = saved ? parseDashboardWidgets(JSON.parse(saved.widgets)) : null;
  return NextResponse.json({ widgets: widgets ?? defaultDashboardWidgets }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function PUT(request: Request) {
  const session = await AuthService.getSession();
  if (!session || session.role !== 'owner_admin') return NextResponse.json({ error: 'Administrator access required.' }, { status: session ? 403 : 401 });
  if (session.mustChangePassword) return NextResponse.json({ error: 'Change your password first.' }, { status: 403 });
  let input: unknown;
  try { input = await request.json(); } catch { return NextResponse.json({ error: 'Invalid JSON.' }, { status: 400 }); }
  const widgets = parseDashboardWidgets((input as { widgets?: unknown } | null)?.widgets);
  if (!widgets) return NextResponse.json({ error: 'Invalid dashboard widgets.' }, { status: 400 });
  await db.transaction(async tx => {
    const [old] = await tx.select().from(dashboardLayouts).where(eq(dashboardLayouts.userId, session.userId)).limit(1);
    await tx.insert(dashboardLayouts).values({ userId: session.userId, widgets: JSON.stringify(widgets) })
      .onConflictDoUpdate({ target: dashboardLayouts.userId, set: { widgets: JSON.stringify(widgets), updatedAt: new Date() } });
    await tx.insert(auditLogs).values({ actorId: session.userId, actorName: session.fullName, action: 'DASHBOARD_LAYOUT_UPDATE', entityType: 'dashboard_layout', entityId: session.userId, oldValues: old?.widgets ?? null, newValues: JSON.stringify(widgets), reason: 'Administrator changed dashboard layout' });
  });
  return NextResponse.json({ widgets }, { headers: { 'Cache-Control': 'no-store' } });
}
