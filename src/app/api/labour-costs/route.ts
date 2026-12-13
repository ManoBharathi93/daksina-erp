import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { and, desc, inArray, gte, lt } from 'drizzle-orm';
import { db } from '@/db';
import { projectExpenses, projects } from '@/db/schema';
import { AuthService } from '@/services/auth';
import { AuditService } from '@/services/audit';
import { RetentionService } from '@/services/retention';
import { getStorageProvider, validateUploadedFile } from '@/services/storage';
import { positiveDecimal, requiredText } from '@/services/operations';
import { canManageLabourProject, isLabourCategory, validLabourMonth } from '@/services/labour-costs';
import { canAccessProject } from '@/services/daily-report-access';

export const runtime = 'nodejs';
const categories = ['labour_transport', 'labour_room_rent'];
const bad = (error: unknown) => NextResponse.json({ error: error instanceof Error ? error.message : 'Could not save labour cost.' }, { status: 400 });

export async function GET(req: NextRequest) {
  const session = await AuthService.getSession();
  if (!session) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });
  if (!['owner_admin', 'project_manager'].includes(session.role)) return NextResponse.json({ error: 'Access denied.' }, { status: 403 });
  try {
    const month = req.nextUrl.searchParams.get('month') || new Date().toISOString().slice(0, 7);
    const from = validLabourMonth(month), to = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 1)).toISOString().slice(0, 10);
    const projectRows = await db.select({ id: projects.id, name: projects.name, code: projects.projectCode, site: projects.siteLocation, managerId: projects.projectManagerId }).from(projects);
    const visible = session.role === 'owner_admin' ? projectRows : projectRows.filter(p => canAccessProject(session, { projectManagerId: p.managerId, siteLocation: p.site }));
    const rows = visible.length ? await db.select().from(projectExpenses).where(and(inArray(projectExpenses.projectId, visible.map(p => p.id)), inArray(projectExpenses.category, categories), gte(projectExpenses.expenseDate, from), lt(projectExpenses.expenseDate, to))).orderBy(desc(projectExpenses.expenseDate), desc(projectExpenses.createdAt)) : [];
    return NextResponse.json({ projects: visible, records: rows, canDelete: session.role === 'owner_admin' });
  } catch (error) { return bad(error); }
}

export async function POST(req: NextRequest) {
  const session = await AuthService.getSession();
  if (!session) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });
  if (!['owner_admin', 'project_manager'].includes(session.role)) return NextResponse.json({ error: 'Access denied.' }, { status: 403 });
  const form = await req.formData();
  let key: string | null = null;
  try {
    const projectId = requiredText(form.get('projectId'), 'Project', 36);
    if (!(await canManageLabourProject(session, projectId))) return NextResponse.json({ error: 'Choose a project you manage.' }, { status: 403 });
    const category = String(form.get('category') || '');
    if (!isLabourCategory(category)) throw new Error('Choose transport or room rent.');
    const expenseDate = validLabourMonth(String(form.get('month') || ''));
    const totalAmount = positiveDecimal(form.get('amount'), 'Amount');
    const vendorName = requiredText(form.get('vendorName'), 'Payee', 160);
    const description = requiredText(form.get('description'), 'Description', 2000);
    const file = form.get('bill');
    if (file instanceof File && file.size) {
      const buffer = Buffer.from(await file.arrayBuffer());
      const checked = validateUploadedFile(buffer, file.type, file.name);
      if (!checked.valid || !checked.detectedMime?.startsWith('image/')) throw new Error('Upload a JPG, PNG or WebP bill image.');
      key = `labour-bills/${expenseDate.slice(0, 4)}/${crypto.randomUUID()}`;
      await getStorageProvider().saveFile(key, buffer, checked.detectedMime);
    }
    const [record] = await db.insert(projectExpenses).values({ projectId, expenseDate, category, vendorName, description, invoiceReference: String(form.get('reference') || '').trim() || null, taxableAmount: totalAmount, totalAmount, taxAmount: '0.00', receiptStorageKey: key, status: session.role === 'owner_admin' ? 'approved' : 'pending_approval', approvedBy: session.role === 'owner_admin' ? session.userId : null, approvedAt: session.role === 'owner_admin' ? new Date() : null, retentionUntil: RetentionService.calculateRetentionDate(8) }).returning();
    await AuditService.log({ actorId: session.userId, actorName: session.fullName, action: 'LABOUR_COST_CREATED', entityType: 'project_expenses', entityId: record.id, newValues: record, reason: description });
    return NextResponse.json({ record });
  } catch (error) { if (key) await getStorageProvider().deleteFile(key).catch(() => undefined); return bad(error); }
}
