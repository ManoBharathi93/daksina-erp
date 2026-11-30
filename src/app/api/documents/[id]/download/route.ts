import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db';
import { employeeDocuments, employees } from '@/db/schema';
import { eq } from 'drizzle-orm';
import { AuthService } from '@/services/auth';
import { getStorageProvider } from '@/services/storage';
import { canManageEmployeeFile } from '@/services/employee-file-access';

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await AuthService.getSession();
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized: Session required.' }, { status: 401 });
    }

    const { id: documentId } = await params;

    const [doc] = await db
      .select()
      .from(employeeDocuments)
      .where(eq(employeeDocuments.id, documentId))
      .limit(1);

    if (!doc) {
      return NextResponse.json({ error: 'Document not found.' }, { status: 404 });
    }

    const isOwnerEmployee = session.employeeId === doc.employeeId;
    const [employee] = await db.select().from(employees).where(eq(employees.id, doc.employeeId)).limit(1);
    const canManageFile = employee ? await canManageEmployeeFile(session, employee) : false;
    if (!canManageFile && !isOwnerEmployee) {
      return NextResponse.json(
        { error: 'Forbidden: Employee documents are restricted to HR, administrators, and the employee.' },
        { status: 403 }
      );
    }

    const storage = getStorageProvider();
    const { buffer } = await storage.readFile(doc.storageKey);

    // Stream file with strict security headers
    return new NextResponse(buffer as any, {
      status: 200,
      headers: {
        'Content-Type': doc.mimeType || 'application/octet-stream',
        'Content-Disposition': `inline; filename="${encodeURIComponent(doc.fileName)}"`,
        'Content-Length': buffer.length.toString(),
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'private, no-cache, no-store, must-revalidate',
      },
    });
  } catch (error: any) {
    console.error('[Document Download Error]', error);
    return NextResponse.json({ error: 'Failed to download document.' }, { status: 500 });
  }
}
