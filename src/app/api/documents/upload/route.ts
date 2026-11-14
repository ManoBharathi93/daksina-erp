import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { TrialStorageLimitError } from '@/services/postgres-storage';
import { db } from '@/db';
import { employeeDocuments, employees } from '@/db/schema';
import { eq } from 'drizzle-orm';
import { AuthService } from '@/services/auth';
import { getStorageProvider, validateUploadedFile } from '@/services/storage';
import { AuditService } from '@/services/audit';
import { RetentionService } from '@/services/retention';

export async function POST(req: NextRequest) {
  try {
    const session = await AuthService.getSession();
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized: Session required.' }, { status: 401 });
    }

    const formData = await req.formData();
    const file = formData.get('file') as File | null;
    const employeeId = formData.get('employeeId') as string;
    const category = (formData.get('category') as string) || 'other';
    const documentName = formData.get('documentName') as string;
    const documentDate = (formData.get('documentDate') as string) || new Date().toISOString().split('T')[0];
    const expiryDate = formData.get('expiryDate') as string | null;
    const notes = formData.get('notes') as string | null;

    if (!file || !employeeId || !documentName) {
      return NextResponse.json(
        { error: 'File, Employee ID, and Document Name are required.' },
        { status: 400 }
      );
    }

    const canUpload = session.role === 'owner_admin' || session.role === 'hr_manager' || session.employeeId === employeeId;
    if (!canUpload) {
      return NextResponse.json({ error: 'Forbidden: Document upload is restricted to HR, administrators, or the employee.' }, { status: 403 });
    }

    const [emp] = await db.select().from(employees).where(eq(employees.id, employeeId)).limit(1);
    if (!emp) {
      return NextResponse.json({ error: 'Employee not found.' }, { status: 404 });
    }

    // Read file buffer and validate magic bytes
    const arrayBuffer = await file.arrayBuffer();
    const fileBuffer = Buffer.from(arrayBuffer);

    const validation = validateUploadedFile(fileBuffer, file.type, file.name);
    if (!validation.valid) {
      return NextResponse.json({ error: validation.error }, { status: 400 });
    }

    // Generate random secure storage key (never use client-supplied filename as storage path)
    const ext = file.name.split('.').pop() || 'bin';
    const randomKey = `documents/${new Date().getFullYear()}/${crypto.randomBytes(16).toString('hex')}.${ext}`;

    const storage = getStorageProvider();
    const savedMetadata = await storage.saveFile(randomKey, fileBuffer, validation.detectedMime || file.type);

    const retentionDate = RetentionService.calculateRetentionDate(5);

    const [doc] = await db
      .insert(employeeDocuments)
      .values({
        employeeId,
        category,
        documentName,
        storageKey: randomKey,
        fileName: file.name,
        fileSize: savedMetadata.sizeBytes,
        mimeType: savedMetadata.mimeType,
        sha256Hash: savedMetadata.sha256,
        uploadedBy: session.userId,
        documentDate,
        expiryDate: expiryDate || null,
        notes: notes || null,
        retentionUntil: retentionDate,
      })
      .returning();

    await AuditService.log({
      actorId: session.userId,
      actorName: session.fullName,
      action: 'DOCUMENT_UPLOADED',
      entityType: 'employee_documents',
      entityId: doc.id,
      reason: `Uploaded document "${documentName}" (${category}) for employee ${emp.employeeCode}`,
    });

    return NextResponse.json({
      success: true,
      message: 'Document uploaded successfully.',
      document: {
        id: doc.id,
        documentName: doc.documentName,
        category: doc.category,
        fileName: doc.fileName,
        fileSize: doc.fileSize,
        sha256Hash: doc.sha256Hash,
      },
    });
  } catch (error: any) {
    if (error instanceof TrialStorageLimitError) return NextResponse.json({ error: error.message }, { status: 507 });
    console.error('[Document Upload Error]', error);
    return NextResponse.json({ error: error.message || 'Failed to upload document.' }, { status: 500 });
  }
}
