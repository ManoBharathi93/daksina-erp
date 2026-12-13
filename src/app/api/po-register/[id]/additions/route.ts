import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '@/db';
import { customerPoAdditions, customerPurchaseOrders, projects } from '@/db/schema';
import { AuthService } from '@/services/auth';
import { AuditService } from '@/services/audit';
import { getStorageProvider } from '@/services/storage';
import { storePoPdf } from '@/services/po-files';
import { parsePoAmount, poRoles } from '@/services/po-register';
import { requiredText, validDate } from '@/services/operations';
import { canAccessProject } from '@/services/daily-report-access';

export const runtime = 'nodejs';

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await AuthService.getSession();
  if (!session) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });
  if (!poRoles.has(session.role)) return NextResponse.json({ error: 'Access denied.' }, { status: 403 });
  let stored: Awaited<ReturnType<typeof storePoPdf>> = null;
  try {
    const { id } = await params;
    const [po] = await db.select().from(customerPurchaseOrders).where(eq(customerPurchaseOrders.id, id)).limit(1);
    if (!po) return NextResponse.json({ error: 'PO not found.' }, { status: 404 });
    if (po.status === 'cancelled') throw new Error('Cancelled POs cannot receive additions.');
    if (session.role === 'project_manager') {
      const [project] = await db.select().from(projects).where(eq(projects.id, po.projectId)).limit(1);
      if (!project || !canAccessProject(session, project)) return NextResponse.json({ error: 'Access denied.' }, { status: 403 });
    }
    const form = await req.formData();
    const additionDate = validDate(form.get('additionDate'), 'Additional PO date');
    const amount = parsePoAmount(form.get('amount'));
    const reference = requiredText(form.get('reference'), 'Additional PO reference', 100);
    const note = String(form.get('note') || '').trim().slice(0, 500) || null;
    stored = await storePoPdf(form.get('document'), additionDate.slice(0, 7));
    const [saved] = await db.insert(customerPoAdditions).values({ poId: id, additionDate, amount, reference, note, documentKey: stored?.key, documentFileName: stored?.fileName, createdBy: session.userId }).returning();
    await AuditService.log({ actorId: session.userId, actorName: session.fullName, action: 'CUSTOMER_PO_ADDITION_CREATED', entityType: 'customer_po_additions', entityId: saved.id, reason: `${po.poNumber}: ${reference} +${amount}` });
    return NextResponse.json({ record: saved }, { status: 201 });
  } catch (error) {
    if (stored) await getStorageProvider().deleteFile(stored.key).catch(() => undefined);
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Could not add PO value.' }, { status: 400 });
  }
}
