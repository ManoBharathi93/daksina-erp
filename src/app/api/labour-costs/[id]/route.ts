import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { eq } from 'drizzle-orm';
import { db } from '@/db';
import { projectExpenses } from '@/db/schema';
import { AuthService } from '@/services/auth';
import { AuditService } from '@/services/audit';
import { getStorageProvider, validateUploadedFile } from '@/services/storage';
import { positiveDecimal, requiredText } from '@/services/operations';
import { canManageLabourProject, isLabourCategory, validLabourMonth } from '@/services/labour-costs';

export const runtime = 'nodejs';
type Context = { params: Promise<{ id: string }> };
const bad = (error: unknown) => NextResponse.json({ error: error instanceof Error ? error.message : 'Could not change labour cost.' }, { status: 400 });

export async function PATCH(req: NextRequest, { params }: Context) {
  const session = await AuthService.getSession();
  if (!session) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });
  if (!['owner_admin', 'project_manager'].includes(session.role)) return NextResponse.json({ error: 'Access denied.' }, { status: 403 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: 'Invalid record.' }, { status: 400 });
  const form = await req.formData();
  let newKey: string | null = null;
  try {
    const [previous] = await db.select().from(projectExpenses).where(eq(projectExpenses.id, id)).limit(1);
    if (!previous || !isLabourCategory(previous.category)) return NextResponse.json({ error: 'Labour cost not found.' }, { status: 404 });
    const projectId = requiredText(form.get('projectId'), 'Project', 36);
    if (!(await canManageLabourProject(session, previous.projectId)) || !(await canManageLabourProject(session, projectId))) return NextResponse.json({ error: 'Choose a project you manage.' }, { status: 403 });
    const category = String(form.get('category') || '');
    if (!isLabourCategory(category)) throw new Error('Choose transport or room rent.');
    const expenseDate = validLabourMonth(String(form.get('month') || ''));
    const totalAmount = positiveDecimal(form.get('amount'), 'Amount');
    const vendorName = requiredText(form.get('vendorName'), 'Payee', 160);
    const description = requiredText(form.get('description'), 'Description', 2000);
    const reason = requiredText(form.get('reason'), 'Reason for correction', 500);
    if (reason.length < 5) throw new Error('Explain the correction in at least 5 characters.');
    const file = form.get('bill');
    if (file instanceof File && file.size) {
      const buffer = Buffer.from(await file.arrayBuffer());
      const checked = validateUploadedFile(buffer, file.type, file.name);
      if (!checked.valid || !checked.detectedMime?.startsWith('image/')) throw new Error('Upload a JPG, PNG or WebP bill image.');
      newKey = `labour-bills/${expenseDate.slice(0, 4)}/${crypto.randomUUID()}`;
      await getStorageProvider().saveFile(newKey, buffer, checked.detectedMime);
    }
    const [record] = await db.update(projectExpenses).set({ projectId, expenseDate, category, vendorName, description, invoiceReference: String(form.get('reference') || '').trim() || null, taxableAmount: totalAmount, totalAmount, receiptStorageKey: newKey || previous.receiptStorageKey, status: session.role === 'owner_admin' ? 'approved' : 'pending_approval', approvedBy: session.role === 'owner_admin' ? session.userId : null, approvedAt: session.role === 'owner_admin' ? new Date() : null, updatedAt: new Date() }).where(eq(projectExpenses.id, id)).returning();
    await AuditService.log({ actorId: session.userId, actorName: session.fullName, action: 'LABOUR_COST_EDITED', entityType: 'project_expenses', entityId: id, oldValues: previous, newValues: record, reason });
    return NextResponse.json({ record });
  } catch (error) { if (newKey) await getStorageProvider().deleteFile(newKey).catch(() => undefined); return bad(error); }
}

export async function DELETE(req: NextRequest, { params }: Context) {
  const session = await AuthService.getSession();
  if (!session) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });
  if (session.role !== 'owner_admin') return NextResponse.json({ error: 'Only administrators can delete records.' }, { status: 403 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: 'Invalid record.' }, { status: 400 });
  try {
    const form = await req.formData();
    const reason = requiredText(form.get('reason'), 'Reason for deletion', 500);
    if (reason.length < 5) throw new Error('Explain the deletion in at least 5 characters.');
    const [previous] = await db.select().from(projectExpenses).where(eq(projectExpenses.id, id)).limit(1);
    if (!previous || !isLabourCategory(previous.category)) return NextResponse.json({ error: 'Labour cost not found.' }, { status: 404 });
    await db.delete(projectExpenses).where(eq(projectExpenses.id, id));
    await AuditService.log({ actorId: session.userId, actorName: session.fullName, action: 'LABOUR_COST_DELETED', entityType: 'project_expenses', entityId: id, oldValues: previous, reason });
    return NextResponse.json({ success: true });
  } catch (error) { return bad(error); }
}
