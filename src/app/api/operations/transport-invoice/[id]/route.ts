import { NextResponse } from 'next/server';
import { db } from '@/db';
import { projectTransportation, projects } from '@/db/schema';
import { eq } from 'drizzle-orm';
import { AuthService } from '@/services/auth';
import { getStorageProvider } from '@/services/storage';
import { canAccessProject } from '@/services/daily-report-access';

export const runtime = 'nodejs';
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await AuthService.getSession();
  if (!session) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });
  if (!['owner_admin', 'accountant', 'project_manager', 'supervisor'].includes(session.role)) return NextResponse.json({ error: 'Access denied.' }, { status: 403 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: 'Invalid record.' }, { status: 400 });
  const [result] = await db.select({ transport: projectTransportation, project: projects }).from(projectTransportation).innerJoin(projects, eq(projectTransportation.projectId, projects.id)).where(eq(projectTransportation.id, id)).limit(1);
  if (!result?.transport.invoiceStorageKey) return NextResponse.json({ error: 'Invoice copy unavailable.' }, { status: 404 });
  if (session.role === 'supervisor' && (!session.assignedSite || session.assignedSite.toLowerCase() !== result.project.siteLocation.toLowerCase())) return NextResponse.json({ error: 'Access denied.' }, { status: 403 });
  if (!canAccessProject(session, result.project)) return NextResponse.json({ error: 'Access denied.' }, { status: 403 });
  try {
    const { buffer, metadata } = await getStorageProvider().readFile(result.transport.invoiceStorageKey);
    const sourceExtension = result.transport.invoiceFileName?.split('.').pop()?.toLowerCase();
    const extension = sourceExtension && ['pdf', 'png', 'jpg', 'jpeg', 'webp'].includes(sourceExtension) ? sourceExtension : 'bin';
    const mimeType = metadata.mimeType === 'application/octet-stream' ? ({ pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp' } as Record<string, string>)[extension] || 'application/octet-stream' : metadata.mimeType;
    return new Response(new Uint8Array(buffer), { headers: { 'Content-Type': mimeType, 'Content-Disposition': `attachment; filename="transport-invoice-${id}.${extension}"`, 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' } });
  } catch { return NextResponse.json({ error: 'Invoice copy unavailable.' }, { status: 404 }); }
}
