import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { eq } from 'drizzle-orm';
import { db } from '@/db';
import { projectExpenses, projects } from '@/db/schema';
import { AuthService } from '@/services/auth';
import { canAccess } from '@/services/role-access';
import { canAccessProject } from '@/services/daily-report-access';
import { getStorageProvider, validateUploadedFile } from '@/services/storage';
import { AuditService } from '@/services/audit';

export const runtime = 'nodejs';
type Context = { params: Promise<{ id: string }> };
async function findExpense(id: string) {
  const [row] = await db.select({ expense: projectExpenses, project: projects }).from(projectExpenses).innerJoin(projects, eq(projectExpenses.projectId, projects.id)).where(eq(projectExpenses.id, id)).limit(1);
  return row;
}

export async function GET(_req: NextRequest, { params }: Context) {
  const session = await AuthService.getSession();
  if (!session) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });
  if (!await canAccess(session, 'daily_expenses', 'read')) return NextResponse.json({ error: 'Access denied.' }, { status: 403 });
  const row = await findExpense((await params).id);
  if (!row || !row.expense.receiptStorageKey || !canAccessProject(session, row.project)) return NextResponse.json({ error: 'Bill not found.' }, { status: 404 });
  try {
    const { buffer, metadata } = await getStorageProvider().readFile(row.expense.receiptStorageKey);
    return new NextResponse(new Uint8Array(buffer), { headers: { 'Content-Type': metadata.mimeType, 'Content-Disposition': 'inline', 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' } });
  } catch { return NextResponse.json({ error: 'Bill unavailable.' }, { status: 404 }); }
}

export async function PUT(req: NextRequest, { params }: Context) {
  const session = await AuthService.getSession();
  if (!session) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });
  if (!await canAccess(session, 'daily_expenses', 'update')) return NextResponse.json({ error: 'Access denied.' }, { status: 403 });
  const row = await findExpense((await params).id);
  if (!row || !canAccessProject(session, row.project)) return NextResponse.json({ error: 'Expense not found.' }, { status: 404 });
  const form = await req.formData();
  const file = form.get('bill');
  if (!(file instanceof File) || !file.size) return NextResponse.json({ error: 'Choose a bill photo.' }, { status: 400 });
  const buffer = Buffer.from(await file.arrayBuffer());
  const checked = validateUploadedFile(buffer, file.type, file.name);
  if (!checked.valid || !checked.detectedMime?.startsWith('image/')) return NextResponse.json({ error: 'Upload a JPG, PNG or WebP bill image.' }, { status: 400 });
  const key = `expense-bills/${row.expense.expenseDate.slice(0, 4)}/${crypto.randomUUID()}`;
  const storage = getStorageProvider();
  await storage.saveFile(key, buffer, checked.detectedMime);
  try {
    await db.update(projectExpenses).set({ receiptStorageKey: key, updatedAt: new Date() }).where(eq(projectExpenses.id, row.expense.id));
  } catch (error) { await storage.deleteFile(key).catch(() => undefined); throw error; }
  await AuditService.log({ actorId: session.userId, actorName: session.fullName, action: 'EXPENSE_BILL_REPLACED', entityType: 'project_expenses', entityId: row.expense.id, reason: String(form.get('reason') || 'Bill photo added or replaced') });
  if (row.expense.receiptStorageKey) await storage.deleteFile(row.expense.receiptStorageKey).catch(() => undefined);
  return NextResponse.json({ success: true });
}
