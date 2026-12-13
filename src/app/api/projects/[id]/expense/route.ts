import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db';
import { projects, projectExpenses } from '@/db/schema';
import { eq } from 'drizzle-orm';
import { AuthService } from '@/services/auth';
import { AuditService } from '@/services/audit';
import { RetentionService } from '@/services/retention';
import { Decimal } from 'decimal.js';
import { canAccess } from '@/services/role-access';
import { canAccessProject } from '@/services/daily-report-access';
import crypto from 'crypto';
import { getStorageProvider, validateUploadedFile } from '@/services/storage';

export const runtime = 'nodejs';

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await AuthService.getSession();
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized: Session required.' }, { status: 401 });
    }

    if (!(await canAccess(session, 'daily_expenses', 'create'))) {
      return NextResponse.json({ error: 'Forbidden: Insufficient privileges.' }, { status: 403 });
    }

    const { id: projectId } = await params;
    const isJson = req.headers.get('content-type')?.includes('application/json');
    const form = isJson ? null : await req.formData();
    const body = isJson ? await req.json() : JSON.parse(String(form?.get('expense') || '{}'));
    const {
      expenseDate,
      category,
      vendorName,
      invoiceReference,
      description,
      taxableAmount,
      taxAmount,
      status,
    } = body;

    if (!expenseDate || !category?.trim() || !description?.trim() || taxableAmount === undefined) {
      return NextResponse.json(
        { error: 'Date, category, description, and taxable amount are required.' },
        { status: 400 }
      );
    }

    const [project] = await db.select().from(projects).where(eq(projects.id, projectId)).limit(1);
    if (!project) {
      return NextResponse.json({ error: 'Project not found.' }, { status: 404 });
    }
    if (session.role === 'project_manager' && !canAccessProject(session, project))
      return NextResponse.json({ error: 'Project unavailable.' }, { status: 403 });

    const taxableDec = new Decimal(taxableAmount || 0);
    const taxDec = new Decimal(taxAmount || 0);
    if (!taxableDec.isFinite() || taxableDec.lessThanOrEqualTo(0) || !taxDec.isFinite() || taxDec.isNegative()) {
      return NextResponse.json(
        { error: 'Taxable amount must be greater than zero and tax cannot be negative.' },
        { status: 400 }
      );
    }
    const totalDec = taxableDec.plus(taxDec);

    const expenseStatus = session.role === 'owner_admin' ? (status || 'approved') : 'pending_approval';
    const retentionDate = RetentionService.calculateRetentionDate(8);

    let receiptStorageKey: string | null = null;
    const bill = form?.get('bill');
    if (bill instanceof File && bill.size) {
      const buffer = Buffer.from(await bill.arrayBuffer());
      const checked = validateUploadedFile(buffer, bill.type, bill.name);
      if (!checked.valid || !checked.detectedMime?.startsWith('image/')) return NextResponse.json({ error: 'Upload a JPG, PNG or WebP bill image.' }, { status: 400 });
      receiptStorageKey = `expense-bills/${expenseDate.slice(0, 4)}/${crypto.randomUUID()}`;
      await getStorageProvider().saveFile(receiptStorageKey, buffer, checked.detectedMime);
    }
    let expense;
    try { [expense] = await db
      .insert(projectExpenses)
      .values({
        projectId,
        expenseDate,
        category: category.trim(),
        vendorName: vendorName?.trim() || 'Direct / No vendor',
        invoiceReference: invoiceReference || null,
        description,
        taxableAmount: taxableDec.toFixed(2),
        taxAmount: taxDec.toFixed(2),
        totalAmount: totalDec.toFixed(2),
        receiptStorageKey,
        status: expenseStatus,
        approvedBy: expenseStatus === 'approved' ? session.userId : null,
        approvedAt: expenseStatus === 'approved' ? new Date() : null,
        retentionUntil: retentionDate,
      })
      .returning();
    } catch (error) {
      if (receiptStorageKey) await getStorageProvider().deleteFile(receiptStorageKey).catch(() => undefined);
      throw error;
    }

    await AuditService.log({
      actorId: session.userId,
      actorName: session.fullName,
      action: 'PROJECT_EXPENSE_RECORDED',
      entityType: 'project_expenses',
      entityId: expense.id,
      reason: `Recorded ${category.trim()} expense of ₹${totalDec.toFixed(2)} from ${vendorName?.trim() || 'Direct / No vendor'}`,
    });

    return NextResponse.json({
      success: true,
      message: `Expense of ₹${totalDec.toFixed(2)} recorded. Status: ${expenseStatus}`,
      expense,
    });
  } catch (error: any) {
    console.error('[Expense Record Error]', error);
    return NextResponse.json({ error: error.message || 'Failed to record expense.' }, { status: 500 });
  }
}
