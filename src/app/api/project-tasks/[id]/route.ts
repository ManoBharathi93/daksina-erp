import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '@/db';
import { projectTasks } from '@/db/schema';
import { AuthService } from '@/services/auth';
import { canAccess } from '@/services/role-access';
import { AuditService } from '@/services/audit';
import { canManageProjectTask, taskWithProject, validAssignee } from '@/services/project-task-access';
import { updateTaskInput } from '@/services/project-task-validation';
import { getStorageProvider } from '@/services/storage';

type Context = { params: Promise<{ id: string }> };

export async function PATCH(req: NextRequest, { params }: Context) {
  const session = await AuthService.getSession();
  if (!session) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });
  if (!await canAccess(session, 'project_tasks', 'update')) return NextResponse.json({ error: 'Task update access required.' }, { status: 403 });
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return NextResponse.json({ error: 'Invalid task.' }, { status: 400 });
  const row = await taskWithProject(id);
  if (!row) return NextResponse.json({ error: 'Task not found.' }, { status: 404 });
  if (!canManageProjectTask(session, row.project)) return NextResponse.json({ error: 'Access denied.' }, { status: 403 });
  const parsed = updateTaskInput.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Check the task details.' }, { status: 400 });
  const input = parsed.data;
  if (input.employeeId && !await validAssignee(input.employeeId, row.project.id)) return NextResponse.json({ error: 'Employee is unavailable for this project.' }, { status: 400 });
  const completedAt = input.status === 'done' ? row.task.completedAt ?? new Date() : input.status ? null : row.task.completedAt;
  await db.update(projectTasks).set({ ...input, completedAt, updatedBy: session.userId, updatedAt: new Date() }).where(eq(projectTasks.id, id));
  await AuditService.log({ actorId: session.userId, actorName: session.fullName, action: 'PROJECT_TASK_UPDATED', entityType: 'project_tasks', entityId: id, reason: input.title || input.status || 'Task details updated', oldValues: { status: row.task.status, employeeId: row.task.employeeId }, newValues: input });
  return NextResponse.json({ ok: true });
}

export async function DELETE(_req: NextRequest, { params }: Context) {
  const session = await AuthService.getSession();
  if (!session) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });
  if (session.role !== 'owner_admin') return NextResponse.json({ error: 'Only an administrator may delete tasks.' }, { status: 403 });
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return NextResponse.json({ error: 'Invalid task.' }, { status: 400 });
  const row = await taskWithProject(id);
  if (!row) return NextResponse.json({ error: 'Task not found.' }, { status: 404 });
  await db.delete(projectTasks).where(eq(projectTasks.id, id));
  if (row.task.photoKey) await getStorageProvider().deleteFile(row.task.photoKey).catch(() => undefined);
  await AuditService.log({ actorId: session.userId, actorName: session.fullName, action: 'PROJECT_TASK_DELETED', entityType: 'project_tasks', entityId: id, reason: row.task.title, oldValues: { projectId: row.task.projectId, employeeId: row.task.employeeId, status: row.task.status } });
  return NextResponse.json({ ok: true });
}
