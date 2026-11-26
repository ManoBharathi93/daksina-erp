import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { eq, sql } from 'drizzle-orm';
import { Decimal } from 'decimal.js';
import { db } from '@/db';
import { monthlyInvoices, monthlyInvoicePayments } from '@/db/schema';
import { AuthService } from '@/services/auth';
import { AuditService } from '@/services/audit';
import { getStorageProvider, validateUploadedFile } from '@/services/storage';
import { positiveDecimal, validDate } from '@/services/operations';

export const runtime = 'nodejs';
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await AuthService.getSession();
  if (!session) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });
  if (!['owner_admin', 'accountant'].includes(session.role)) return NextResponse.json({ error: 'Access denied.' }, { status: 403 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: 'Invalid invoice.' }, { status: 400 });
  let storageKey: string | null = null;
  try {
    const form = await req.formData();
    const amount = positiveDecimal(form.get('amount'), 'Amount');
    const receivedDate = validDate(form.get('receivedDate'), 'Received date');
    const file = form.get('receiptFile');
    if (file instanceof File && file.size) {
      const buffer = Buffer.from(await file.arrayBuffer());
      const checked = validateUploadedFile(buffer, file.type, file.name);
      if (!checked.valid) throw new Error(checked.error || 'Invalid payment receipt copy.');
      storageKey = `monthly-receipts/${receivedDate.slice(0, 7)}/${crypto.randomUUID()}`;
      await getStorageProvider().saveFile(storageKey, buffer, checked.detectedMime || file.type);
    }
    const note = String(form.get('note') || '').trim();
    if (note.length > 500) throw new Error('Note must be at most 500 characters.');
    const payment = await db.transaction(async tx => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${id}))`);
      const [invoice] = await tx.select().from(monthlyInvoices).where(eq(monthlyInvoices.id, id)).limit(1);
      if (!invoice) throw new Error('Invoice not found.');
      const history = await tx.select({ amount: monthlyInvoicePayments.amount }).from(monthlyInvoicePayments).where(eq(monthlyInvoicePayments.invoiceId, id));
      const received = history.reduce((sum, row) => sum.plus(row.amount), new Decimal(0));
      if (received.plus(amount).gt(invoice.totalAmount)) throw new Error(`Payment exceeds the remaining balance of ₹${new Decimal(invoice.totalAmount).minus(received).toFixed(2)}.`);
      const [saved] = await tx.insert(monthlyInvoicePayments).values({ invoiceId: id, receivedDate, amount, note: note || null, receiptStorageKey: storageKey, receiptFileName: file instanceof File && file.size ? file.name : null, createdBy: session.userId }).returning();
      return saved;
    });
    await AuditService.log({ actorId: session.userId, actorName: session.fullName, action: 'MONTHLY_INVOICE_PAYMENT_RECORDED', entityType: 'monthly_invoices', entityId: id, reason: `${amount} received on ${receivedDate}` });
    return NextResponse.json({ payment }, { status: 201 });
  } catch (error) {
    if (storageKey) await getStorageProvider().deleteFile(storageKey).catch(() => undefined);
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Could not record payment.' }, { status: 400 });
  }
}
