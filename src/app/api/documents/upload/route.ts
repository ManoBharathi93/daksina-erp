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
import { canManageEmployeeFile } from '@/services/employee-file-access';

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
    const replaceDocumentId = formData.get('replaceDocumentId') as string | null;

    if (!file || !employeeId || !documentName) {
      return NextResponse.json(
        { error: 'File, Employee ID, and Document Name are required.' },
        { status: 400 }
      );
    }

    const [emp] = await db.select().from(employees).where(eq(employees.id, employeeId)).limit(1);
    if (!emp) {
      return NextResponse.json({ error: 'Employee not found.' }, { status: 404 });
    }
    if (!(await canManageEmployeeFile(session, emp)) && session.employeeId !== employeeId) {
      return NextResponse.json({ error: 'You cannot upload this employee document.' }, { status: 403 });
    }

    let previousDocument: typeof employeeDocuments.$inferSelect | null = null;
    if (replaceDocumentId) {
      [previousDocument] = await db.select().from(employeeDocuments).where(eq(employeeDocuments.id, replaceDocumentId)).limit(1);
      if (!previousDocument || previousDocument.employeeId !== employeeId) {
        return NextResponse.json({ error: 'The document to replace was not found for this employee.' }, { status: 404 });
      }
      const [newer] = await db.select({ id: employeeDocuments.id }).from(employeeDocuments).where(eq(employeeDocuments.previousVersionId, replaceDocumentId)).limit(1);
      if (newer) return NextResponse.json({ error: 'This document has already been replaced. Refresh and select the latest version.' }, { status: 409 });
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

    let doc: typeof employeeDocuments.$inferSelect;
    try {
      [doc] = await db
        .insert(employeeDocuments)
        .values({
        employeeId,
        category: previousDocument?.category ?? category,
        documentName: previousDocument?.documentName ?? documentName,
        storageKey: randomKey,
        fileName: file.name,
        fileSize: savedMetadata.sizeBytes,
        mimeType: savedMetadata.mimeType,
        sha256Hash: savedMetadata.sha256,
        uploadedBy: session.userId,
        documentDate,
        expiryDate: expiryDate || null,
        notes: notes || null,
        version: previousDocument ? previousDocument.version + 1 : 1,
        previousVersionId: previousDocument?.id ?? null,
        retentionUntil: retentionDate,
        })
        .returning();
    } catch (error) {
      await storage.deleteFile(randomKey).catch((cleanupError) => console.error('[Document Cleanup Error]', cleanupError));
      throw error;
    }

    await AuditService.log({
      actorId: session.userId,
      actorName: session.fullName,
      action: previousDocument ? 'DOCUMENT_REPLACED' : 'DOCUMENT_UPLOADED',
      entityType: 'employee_documents',
      entityId: doc.id,
      reason: previousDocument ? `Replaced version ${previousDocument.version} of ${previousDocument.documentName} for employee ${emp.employeeCode}` : `Uploaded document "${documentName}" (${category}) for employee ${emp.employeeCode}`,
    });

    return NextResponse.json({
      success: true,
      message: previousDocument ? 'New document version uploaded. The earlier version remains in history.' : 'Document uploaded successfully.',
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
