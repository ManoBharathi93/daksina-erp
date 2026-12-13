import { NextRequest, NextResponse } from 'next/server';
import { and, eq, isNull } from 'drizzle-orm';
import { db } from '@/db';
import { projects, users } from '@/db/schema';
import { AuthService } from '@/services/auth';
import { AuditService } from '@/services/audit';

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await AuthService.getSession();
  if (!session) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });
  if (session.role !== 'owner_admin') return NextResponse.json({ error: 'Only administrators can assign project managers.' }, { status: 403 });
  const { id } = await params;
  const body = await req.json().catch(() => null);
  const managerId = typeof body?.managerId === 'string' ? body.managerId : '';
  const [manager] = await db.select({ id: users.id }).from(users).where(and(eq(users.id, managerId), eq(users.role, 'project_manager'), eq(users.isActive, true), isNull(users.archivedAt))).limit(1);
  if (!manager) return NextResponse.json({ error: 'Choose an active project manager account.' }, { status: 400 });
  const [existing] = await db.select().from(projects).where(eq(projects.id, id)).limit(1);
  if (!existing) return NextResponse.json({ error: 'Project not found.' }, { status: 404 });
  const [project] = await db.update(projects).set({ projectManagerId: manager.id, updatedAt: new Date() }).where(eq(projects.id, id)).returning();
  await AuditService.log({ actorId: session.userId, actorName: session.fullName, action: 'PROJECT_MANAGER_ASSIGNED', entityType: 'projects', entityId: id, reason: `Assigned project manager`, oldValues: { projectManagerId: existing.projectManagerId }, newValues: { projectManagerId: manager.id } });
  return NextResponse.json({ project });
}
