import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '@/db';
import { customerPurchaseOrders, customers, projects } from '@/db/schema';
import { AuthService } from '@/services/auth';
import { AuditService } from '@/services/audit';
import { getStorageProvider } from '@/services/storage';
import { storePoPdf } from '@/services/po-files';
import { calculatePo, poRoles, poStatuses } from '@/services/po-register';
import { requiredText, validDate } from '@/services/operations';
import { canAccessProject } from '@/services/daily-report-access';

export const runtime = 'nodejs';

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await AuthService.getSession();
  if (!session) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });
  if (!poRoles.has(session.role)) return NextResponse.json({ error: 'Access denied.' }, { status: 403 });
  let stored: Awaited<ReturnType<typeof storePoPdf>> = null;
  try {
    const { id } = await params;
    const body = await req.formData();
    const [record] = await db.select().from(customerPurchaseOrders).where(eq(customerPurchaseOrders.id, id)).limit(1);
    if (!record) return NextResponse.json({ error: 'PO not found.' }, { status: 404 });
    if (session.role === 'project_manager') {
      const [project] = await db.select().from(projects).where(eq(projects.id, record.projectId)).limit(1);
      if (!project || !canAccessProject(session, project)) return NextResponse.json({ error: 'Access denied.' }, { status: 403 });
    }
    const poNumber = requiredText(body.get('poNumber'), 'PO number', 100).toUpperCase();
    const poDate = validDate(body.get('poDate'), 'PO date');
    const customerId = requiredText(body.get('customerId'), 'Customer ID', 36);
    const projectId = requiredText(body.get('projectId'), 'Project ID', 36);
    const [customer] = await db.select({ id: customers.id }).from(customers).where(eq(customers.id, customerId)).limit(1);
    const [newProject] = await db.select({ customerId: projects.customerId, managerId: projects.projectManagerId, siteLocation: projects.siteLocation }).from(projects).where(eq(projects.id, projectId)).limit(1);
    if (!customer || !newProject || newProject.customerId !== customer.id) throw new Error('Choose a project belonging to the selected customer.');
    if (!canAccessProject(session, { projectManagerId: newProject.managerId, siteLocation: newProject.siteLocation })) return NextResponse.json({ error: 'Choose a project assigned to you.' }, { status: 403 });
    const status = requiredText(body.get('status'), 'Status', 20);
    if (!poStatuses.has(status)) throw new Error('Invalid PO status.');
    const workDescription = requiredText(body.get('workDescription'), 'Work description', 1000);
    const reason = requiredText(body.get('reason'), 'Correction reason', 500);
    const rate = calculatePo(record.basicValue, '0', String(body.get('gstPercent'))).rate;
    const file = body.get('document');
    if (file instanceof File && file.size && record.documentKey) throw new Error('The original PO PDF is already attached.');
    stored = await storePoPdf(file, poDate.slice(0, 7));
    const [saved] = await db.update(customerPurchaseOrders).set({ poNumber, poDate, customerId, projectId, siteLocation: newProject.siteLocation, status, workDescription, gstPercent: rate, documentKey: stored?.key || record.documentKey, documentFileName: stored?.fileName || record.documentFileName, updatedAt: new Date() }).where(eq(customerPurchaseOrders.id, id)).returning();
    await AuditService.log({ actorId: session.userId, actorName: session.fullName, action: 'CUSTOMER_PO_UPDATED', entityType: 'customer_purchase_orders', entityId: id, reason });
    return NextResponse.json({ record: saved });
  } catch (error) {
    if (stored) await getStorageProvider().deleteFile(stored.key).catch(() => undefined);
    const message = error instanceof Error ? error.message : 'Could not update PO.';
    return NextResponse.json({ error: /duplicate key|unique constraint/i.test(message) ? 'This customer already has a PO with that number.' : message }, { status: /duplicate key|unique constraint/i.test(message) ? 409 : 400 });
  }
}
