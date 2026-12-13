import { NextRequest, NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { db } from '@/db';
import { customerPoAdditions, customerPurchaseOrders, projects } from '@/db/schema';
import { AuthService } from '@/services/auth';
import { poRoles } from '@/services/po-register';
import { getStorageProvider } from '@/services/storage';
import { canAccessProject } from '@/services/daily-report-access';

export const runtime = 'nodejs';

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await AuthService.getSession();
  if (!session) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });
  if (!poRoles.has(session.role)) return NextResponse.json({ error: 'Access denied.' }, { status: 403 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: 'Invalid PO.' }, { status: 400 });
  const [po] = await db.select().from(customerPurchaseOrders).where(eq(customerPurchaseOrders.id, id)).limit(1);
  if (!po) return NextResponse.json({ error: 'PO not found.' }, { status: 404 });
  if (session.role === 'project_manager') {
    const [project] = await db.select().from(projects).where(eq(projects.id, po.projectId)).limit(1);
    if (!project || !canAccessProject(session, project)) return NextResponse.json({ error: 'Access denied.' }, { status: 403 });
  }
  let key = po.documentKey;
  const additionId = req.nextUrl.searchParams.get('addition');
  if (additionId) {
    if (!/^[0-9a-f-]{36}$/i.test(additionId)) return NextResponse.json({ error: 'Invalid additional PO.' }, { status: 400 });
    const [addition] = await db.select().from(customerPoAdditions).where(and(eq(customerPoAdditions.id, additionId), eq(customerPoAdditions.poId, id))).limit(1);
    if (!addition) return NextResponse.json({ error: 'Additional PO not found.' }, { status: 404 });
    key = addition.documentKey;
  }
  if (!key) return NextResponse.json({ error: 'No PDF attached.' }, { status: 404 });
  try {
    const { buffer } = await getStorageProvider().readFile(key);
    return new Response(new Uint8Array(buffer), { headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="customer-po-${id}${additionId ? '-addition' : ''}.pdf"`, 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' } });
  } catch { return NextResponse.json({ error: 'PDF unavailable.' }, { status: 404 }); }
}
