import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { and, desc, gte, inArray, lt } from 'drizzle-orm';
import { Decimal } from 'decimal.js';
import { db } from '@/db';
import { monthlyInvoices, monthlyInvoicePayments } from '@/db/schema';
import { AuthService } from '@/services/auth';
import { AuditService } from '@/services/audit';
import { getStorageProvider, validateUploadedFile } from '@/services/storage';
import { calculateInvoice, invoiceBalance } from '@/services/invoice-register';
import { requiredText, validDate } from '@/services/operations';

export const runtime = 'nodejs';
const allowed = new Set(['owner_admin', 'accountant']);

export async function GET(req: NextRequest) {
  const session = await AuthService.getSession();
  if (!session) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });
  if (!allowed.has(session.role)) return NextResponse.json({ error: 'Access denied.' }, { status: 403 });
  const month = req.nextUrl.searchParams.get('month') || '';
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return NextResponse.json({ error: 'Choose a valid month.' }, { status: 400 });
  const start = `${month}-01`;
  const next = new Date(`${start}T00:00:00Z`); next.setUTCMonth(next.getUTCMonth() + 1);
  try {
    const all = await db.select().from(monthlyInvoices).where(and(gte(monthlyInvoices.invoiceDate, start), lt(monthlyInvoices.invoiceDate, next.toISOString().slice(0, 10)))).orderBy(desc(monthlyInvoices.invoiceDate), desc(monthlyInvoices.createdAt));
    const payments = all.length ? await db.select().from(monthlyInvoicePayments).where(inArray(monthlyInvoicePayments.invoiceId, all.map(row => row.id))).orderBy(desc(monthlyInvoicePayments.receivedDate), desc(monthlyInvoicePayments.createdAt)) : [];
    const company = (req.nextUrl.searchParams.get('company') || '').trim().toLowerCase();
    const entries = all.filter(row => !company || row.company.toLowerCase() === company).map(row => {
      const history = payments.filter(payment => payment.invoiceId === row.id);
      const received = history.reduce((sum, payment) => sum.plus(payment.amount), new Decimal(0));
      return { ...row, payments: history, receivedAmount: received.toFixed(2), ...invoiceBalance(row.totalAmount, received.toFixed(2)), receivedDate: history.length ? history[0].receivedDate : null };
    });
    const sum = (field: 'basicAmount' | 'gstAmount' | 'totalAmount' | 'receivedAmount' | 'balance') => entries.reduce((value, row) => value.plus(row[field]), new Decimal(0)).toFixed(2);
    return NextResponse.json({ entries, companies: [...new Set(all.map(row => row.company))].sort(), summary: { count: entries.length, basic: sum('basicAmount'), gst: sum('gstAmount'), total: sum('totalAmount'), received: sum('receivedAmount'), pending: sum('balance'), receivedCount: entries.filter(row => row.status === 'Received').length, pendingCount: entries.filter(row => row.status !== 'Received').length } });
  } catch (error) { console.error('[Invoice register GET]', error); return NextResponse.json({ error: 'Could not load invoice register.' }, { status: 500 }); }
}

export async function POST(req: NextRequest) {
  const session = await AuthService.getSession();
  if (!session) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });
  if (!allowed.has(session.role)) return NextResponse.json({ error: 'Access denied.' }, { status: 403 });
  let storageKey: string | null = null;
  try {
    const form = await req.formData();
    const invoiceNumber = requiredText(form.get('invoiceNumber'), 'Invoice number', 100);
    const invoiceDate = validDate(form.get('invoiceDate'), 'Invoice date');
    const company = requiredText(form.get('company'), 'Company');
    const description = requiredText(form.get('description'), 'Description', 1000);
    const amounts = calculateInvoice(form.get('basicAmount'), form.get('gstPercent'));
    const file = form.get('invoiceFile');
    if (file instanceof File && file.size) {
      const buffer = Buffer.from(await file.arrayBuffer());
      const checked = validateUploadedFile(buffer, file.type, file.name);
      if (!checked.valid) throw new Error(checked.error || 'Invalid invoice copy.');
      storageKey = `monthly-invoices/${invoiceDate.slice(0, 7)}/${crypto.randomUUID()}`;
      await getStorageProvider().saveFile(storageKey, buffer, checked.detectedMime || file.type);
    }
    const [saved] = await db.insert(monthlyInvoices).values({ invoiceNumber, invoiceDate, company, description, basicAmount: amounts.basic, gstPercent: amounts.rate, gstAmount: amounts.gst, totalAmount: amounts.total, invoiceStorageKey: storageKey, invoiceFileName: file instanceof File && file.size ? file.name : null, createdBy: session.userId }).returning();
    await AuditService.log({ actorId: session.userId, actorName: session.fullName, action: 'MONTHLY_INVOICE_CREATED', entityType: 'monthly_invoices', entityId: saved.id, reason: `${invoiceNumber}: ${company} ${amounts.total}` });
    return NextResponse.json({ record: saved }, { status: 201 });
  } catch (error) {
    if (storageKey) await getStorageProvider().deleteFile(storageKey).catch(() => undefined);
    const message = error instanceof Error ? error.message : 'Could not create invoice.';
    return NextResponse.json({ error: /duplicate key|unique constraint/i.test(message) ? 'Invoice number already exists.' : message }, { status: /duplicate key|unique constraint/i.test(message) ? 409 : 400 });
  }
}
