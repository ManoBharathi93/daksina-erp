import crypto from 'crypto';
import sharp from 'sharp';
import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '@/db';
import { projectTasks } from '@/db/schema';
import { AuthService } from '@/services/auth';
import { canAccess } from '@/services/role-access';
import { AuditService } from '@/services/audit';
import { canManageProjectTask, taskWithProject } from '@/services/project-task-access';
import { getStorageProvider } from '@/services/storage';

type Context = { params: Promise<{ id: string }> };
async function authorized(id: string) {
  if (!z.uuid().safeParse(id).success) return null;
  const session = await AuthService.getSession();
  const row = await taskWithProject(id);
  return session && row && canManageProjectTask(session, row.project) ? { session, row } : null;
}
export async function GET(_req: NextRequest, { params }: Context) {
  const { id } = await params;
  const access = await authorized(id);
  if (!access) return NextResponse.json({ error: 'Photo unavailable.' }, { status: 404 });
  if (!await canAccess(access.session, 'project_tasks', 'read')) return NextResponse.json({ error: 'Photo unavailable.' }, { status: 404 });
  if (!access.row.task.photoKey) return NextResponse.json({ error: 'Photo not found.' }, { status: 404 });
  const { buffer } = await getStorageProvider().readFile(access.row.task.photoKey);
  return new NextResponse(new Uint8Array(buffer), { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' } });
}
export async function POST(req: NextRequest, { params }: Context) {
  const { id } = await params;
  const access = await authorized(id);
  if (!access) return NextResponse.json({ error: 'Task unavailable.' }, { status: 404 });
  if (!await canAccess(access.session, 'project_tasks', 'update')) return NextResponse.json({ error: 'Task unavailable.' }, { status: 404 });
  if (access.row.task.status !== 'done') return NextResponse.json({ error: 'Mark the task Done before attaching a completion photo.' }, { status: 400 });
  const form = await req.formData();
  const file = form.get('photo');
  if (!(file instanceof File) || file.size < 100 || file.size > 5_000_000 || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type))
    return NextResponse.json({ error: 'Choose a JPEG, PNG or WebP photo under 5 MB.' }, { status: 400 });
  let buffer: Buffer;
  try { buffer = await sharp(Buffer.from(await file.arrayBuffer())).rotate().resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 80 }).toBuffer(); }
  catch { return NextResponse.json({ error: 'Could not read this image.' }, { status: 400 }); }
  const storage = getStorageProvider();
  const key = `project-tasks/${id}/${crypto.randomBytes(12).toString('hex')}.jpg`;
  await storage.saveFile(key, buffer, 'image/jpeg');
  try { await db.update(projectTasks).set({ photoKey: key, updatedBy: access.session.userId, updatedAt: new Date() }).where(eq(projectTasks.id, id)); }
  catch { await storage.deleteFile(key); throw new Error('Could not attach photo.'); }
  if (access.row.task.photoKey) await storage.deleteFile(access.row.task.photoKey).catch(() => undefined);
  await AuditService.log({ actorId: access.session.userId, actorName: access.session.fullName, action: 'PROJECT_TASK_PHOTO_SAVED', entityType: 'project_tasks', entityId: id, reason: access.row.task.title, oldValues: { hadPhoto: !!access.row.task.photoKey }, newValues: { hasPhoto: true } });
  return NextResponse.json({ ok: true });
}
