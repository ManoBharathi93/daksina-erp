import { NextResponse } from 'next/server';
import { sql, eq } from 'drizzle-orm';
import { db } from '@/db';
import { websiteEnquiries } from '@/db/schema';
import { enquiryInput, readEnquiryBody } from '@/services/enquiry-validation';

export async function POST(request: Request) {
  let input;
  try { input = enquiryInput.parse(await readEnquiryBody(request)); }
  catch { return NextResponse.json({ error: 'Please check all fields and try again.' }, { status: 400 }); }
  try {
    const result = await db.transaction(async tx => {
      // Shared database lock makes limits and duplicate prevention consistent across instances.
      await tx.execute(sql`SELECT pg_advisory_xact_lock(18470269)`);
      const [existing] = await tx.select().from(websiteEnquiries).where(eq(websiteEnquiries.submissionKey, input.submissionKey));
      if (existing) {
        if (existing.email !== input.email || existing.message !== input.message || existing.name !== input.name || existing.company !== input.company || existing.service !== input.service) return { conflict: true };
        return { id: existing.id };
      }
      const counts = await tx.execute(sql`SELECT count(*)::int AS total, count(*) FILTER (WHERE email = ${input.email})::int AS sender FROM website_enquiries WHERE created_at > now() - interval '1 hour'`);
      const count = counts.rows[0] as { total: number; sender: number };
      if (count.total >= 100 || count.sender >= 5) return { limited: true };
      const [saved] = await tx.insert(websiteEnquiries).values(input).returning({ id: websiteEnquiries.id });
      return saved;
    });
    if ('limited' in result) return NextResponse.json({ error: 'Too many enquiries. Please try again in an hour or call our team.' }, { status: 429, headers: { 'Retry-After': '3600' } });
    if ('conflict' in result) return NextResponse.json({ error: 'Please refresh the page before sending another enquiry.' }, { status: 409 });
    return NextResponse.json({ reference: result.id }, { status: 201 });
  } catch {
    return NextResponse.json({ error: 'Your enquiry could not be saved. Please try again or call our team.' }, { status: 503 });
  }
}
