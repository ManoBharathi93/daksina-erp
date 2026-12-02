import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '@/db';
import { projectExpenses } from '@/db/schema';
import { AuthService } from '@/services/auth';
import { getStorageProvider } from '@/services/storage';
import { canManageLabourProject, isLabourCategory } from '@/services/labour-costs';

export const runtime = 'nodejs';
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await AuthService.getSession();
  if (!session) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });
  if (!['owner_admin', 'project_manager'].includes(session.role)) return NextResponse.json({ error: 'Access denied.' }, { status: 403 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: 'Invalid record.' }, { status: 400 });
  const [record] = await db.select().from(projectExpenses).where(eq(projectExpenses.id, id)).limit(1);
  if (!record || !isLabourCategory(record.category) || !record.receiptStorageKey) return NextResponse.json({ error: 'Bill image unavailable.' }, { status: 404 });
  if (!(await canManageLabourProject(session, record.projectId))) return NextResponse.json({ error: 'Access denied.' }, { status: 403 });
  try {
    const { buffer, metadata } = await getStorageProvider().readFile(record.receiptStorageKey);
    return new Response(new Uint8Array(buffer), { headers: { 'Content-Type': metadata.mimeType.startsWith('image/') ? metadata.mimeType : 'application/octet-stream', 'Content-Disposition': `inline; filename="labour-bill-${id}"`, 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' } });
  } catch { return NextResponse.json({ error: 'Bill image unavailable.' }, { status: 404 }); }
}
