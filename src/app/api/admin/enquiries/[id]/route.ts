import { NextResponse } from 'next/server';
import { asc, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '@/db';
import { websiteEnquiries, websiteEnquiryHistory } from '@/db/schema';
import { AuthService } from '@/services/auth';
import { enquiryUpdate, readEnquiryBody } from '@/services/enquiry-validation';

type Context = { params: Promise<{ id: string }> };
export async function GET(_request: Request, context: Context) {
  const session = await AuthService.getSession();
  if (!session || session.role !== 'owner_admin') return NextResponse.json({ error: 'Administrator access required.' }, { status: session ? 403 : 401 });
  const { id } = await context.params;
  if (!z.uuid().safeParse(id).success) return NextResponse.json({ error: 'Invalid enquiry.' }, { status: 400 });
  const [item] = await db.select().from(websiteEnquiries).where(eq(websiteEnquiries.id, id));
  if (!item) return NextResponse.json({ error: 'Enquiry not found.' }, { status: 404 });
  const history = await db.select().from(websiteEnquiryHistory).where(eq(websiteEnquiryHistory.enquiryId, id)).orderBy(asc(websiteEnquiryHistory.createdAt));
  return NextResponse.json({ item, history }, { headers: { 'Cache-Control': 'no-store' } });
}
export async function PATCH(request: Request, context: Context) {
  const session = await AuthService.getSession();
  if (!session || session.role !== 'owner_admin') return NextResponse.json({ error: 'Administrator access required.' }, { status: session ? 403 : 401 });
  const { id } = await context.params;
  let input;
  try { z.uuid().parse(id); input = enquiryUpdate.parse(await readEnquiryBody(request)); }
  catch { return NextResponse.json({ error: 'Please check the status and note (maximum 2,000 characters).' }, { status: 400 }); }
  const found = await db.transaction(async tx => {
    const [item] = await tx.select().from(websiteEnquiries).where(eq(websiteEnquiries.id, id)).for('update');
    if (!item) return false;
    if (item.status === input.status && !input.note) return true;
    await tx.update(websiteEnquiries).set({ status: input.status, updatedAt: sql`now()` }).where(eq(websiteEnquiries.id, id));
    await tx.insert(websiteEnquiryHistory).values({ enquiryId: id, actorId: session.userId, actorName: session.fullName, ...input });
    return true;
  });
  return NextResponse.json(found ? { success: true } : { error: 'Enquiry not found.' }, { status: found ? 200 : 404 });
}
