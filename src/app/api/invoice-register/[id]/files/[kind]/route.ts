import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '@/db';
import { monthlyInvoices, monthlyInvoicePayments } from '@/db/schema';
import { AuthService } from '@/services/auth';
import { getStorageProvider } from '@/services/storage';

export const runtime = 'nodejs';
export async function GET(_req: Request, { params }: { params: Promise<{ id: string; kind: string }> }) {
  const session = await AuthService.getSession();
  if (!session) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });
  if (!['owner_admin', 'accountant'].includes(session.role)) return NextResponse.json({ error: 'Access denied.' }, { status: 403 });
  const { id, kind } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id) || !['invoice', 'receipt'].includes(kind)) return NextResponse.json({ error: 'Invalid file.' }, { status: 400 });
  const [invoice] = await db.select({ id: monthlyInvoices.id, key: monthlyInvoices.invoiceStorageKey, fileName: monthlyInvoices.invoiceFileName }).from(monthlyInvoices).where(eq(monthlyInvoices.id, id)).limit(1);
  if (!invoice) return NextResponse.json({ error: 'Invoice not found.' }, { status: 404 });
  let key = invoice.key, fileName = invoice.fileName;
  if (kind === 'receipt') {
    const paymentId = new URL(_req.url).searchParams.get('payment') || '';
    if (!/^[0-9a-f-]{36}$/i.test(paymentId)) return NextResponse.json({ error: 'Invalid payment.' }, { status: 400 });
    const [payment] = await db.select().from(monthlyInvoicePayments).where(eq(monthlyInvoicePayments.id, paymentId)).limit(1);
    if (!payment || payment.invoiceId !== id) return NextResponse.json({ error: 'Payment not found.' }, { status: 404 });
    key = payment.receiptStorageKey; fileName = payment.receiptFileName;
  }
  if (!key) return NextResponse.json({ error: 'No copy attached.' }, { status: 404 });
  try {
    const { buffer, metadata } = await getStorageProvider().readFile(key);
    const extension = fileName?.split('.').pop()?.toLowerCase();
    const safeExtension = extension && ['pdf', 'jpg', 'jpeg', 'png', 'webp'].includes(extension) ? extension : 'bin';
    const mime = metadata.mimeType === 'application/octet-stream' ? ({ pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' } as Record<string, string>)[safeExtension] || 'application/octet-stream' : metadata.mimeType;
    return new Response(new Uint8Array(buffer), { headers: { 'Content-Type': mime, 'Content-Disposition': `attachment; filename="${kind}-${id}.${safeExtension}"`, 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' } });
  } catch { return NextResponse.json({ error: 'Copy unavailable.' }, { status: 404 }); }
}
