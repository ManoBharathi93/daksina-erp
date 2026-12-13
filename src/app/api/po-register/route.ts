import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '@/db';
import { customerPurchaseOrders, customers, projects } from '@/db/schema';
import { AuthService } from '@/services/auth';
import { AuditService } from '@/services/audit';
import { getStorageProvider } from '@/services/storage';
import { storePoPdf } from '@/services/po-files';
import { calculatePo, getPoRegister, poRoles, poStatuses } from '@/services/po-register';
import { requiredText, validDate } from '@/services/operations';
import { canAccessProject } from '@/services/daily-report-access';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  const session = await AuthService.getSession();
  if (!session) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });
  if (!poRoles.has(session.role)) return NextResponse.json({ error: 'Access denied.' }, { status: 403 });
  try {
    const result = await getPoRegister(session, req.nextUrl.searchParams.get('month') || '', req.nextUrl.searchParams.get('customer') || '', req.nextUrl.searchParams.get('search') || '');
    return NextResponse.json(result);
  } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : 'Could not load PO register.' }, { status: 400 }); }
}

export async function POST(req: NextRequest) {
  const session = await AuthService.getSession();
  if (!session) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });
  if (!poRoles.has(session.role)) return NextResponse.json({ error: 'Access denied.' }, { status: 403 });
  let stored: Awaited<ReturnType<typeof storePoPdf>> = null;
  try {
    const form = await req.formData();
    const poNumber = requiredText(form.get('poNumber'), 'PO number', 100).toUpperCase();
    const poDate = validDate(form.get('poDate'), 'PO date');
    const customerId = requiredText(form.get('customerId'), 'Customer ID', 36);
    const projectId = requiredText(form.get('projectId'), 'Project ID', 36);
    const workDescription = requiredText(form.get('workDescription'), 'Work description', 1000);
    const status = requiredText(form.get('status'), 'Status', 20);
    if (!poStatuses.has(status)) throw new Error('Invalid PO status.');
    const amounts = calculatePo(String(form.get('basicValue')), '0', String(form.get('gstPercent')));
    const [customer] = await db.select({ id: customers.id }).from(customers).where(eq(customers.id, customerId)).limit(1);
    const [project] = await db.select({ id: projects.id, customerId: projects.customerId, managerId: projects.projectManagerId, siteLocation: projects.siteLocation }).from(projects).where(eq(projects.id, projectId)).limit(1);
    if (!customer || !project || project.customerId !== customer.id) throw new Error('Choose a project belonging to the selected customer.');
    if (!canAccessProject(session, { projectManagerId: project.managerId, siteLocation: project.siteLocation })) return NextResponse.json({ error: 'Choose a project assigned to you.' }, { status: 403 });
    stored = await storePoPdf(form.get('document'), poDate.slice(0, 7));
    const [saved] = await db.insert(customerPurchaseOrders).values({ poNumber, poDate, customerId, projectId, siteLocation: project.siteLocation, workDescription, basicValue: amounts.basic, gstPercent: amounts.rate, status, documentKey: stored?.key, documentFileName: stored?.fileName, createdBy: session.userId }).returning();
    await AuditService.log({ actorId: session.userId, actorName: session.fullName, action: 'CUSTOMER_PO_CREATED', entityType: 'customer_purchase_orders', entityId: saved.id, reason: `${poNumber}: ${amounts.basic}` });
    return NextResponse.json({ record: saved }, { status: 201 });
  } catch (error) {
    if (stored) await getStorageProvider().deleteFile(stored.key).catch(() => undefined);
    const message = error instanceof Error ? error.message : 'Could not create PO.';
    return NextResponse.json({ error: /duplicate key|unique constraint/i.test(message) ? 'This customer already has a PO with that number.' : message }, { status: /duplicate key|unique constraint/i.test(message) ? 409 : 400 });
  }
}
