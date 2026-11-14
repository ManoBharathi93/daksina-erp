import { NextResponse } from 'next/server';
import { and, desc, eq, ilike, or, sql } from 'drizzle-orm';
import { db } from '@/db';
import { websiteEnquiries as enquiries } from '@/db/schema';
import { AuthService } from '@/services/auth';

export async function GET(request: Request) {
  const session = await AuthService.getSession();
  if (!session || session.role !== 'owner_admin') return NextResponse.json({ error: 'Administrator access required.' }, { status: session ? 403 : 401 });
  const params = new URL(request.url).searchParams;
  const page = Math.max(1, Math.min(10000, Number(params.get('page')) || 1));
  const search = (params.get('search') || '').slice(0, 120).replace(/[\\%_]/g, '\\$&');
  const status = params.get('status');
  const where = and(status ? eq(enquiries.status, status) : undefined, search ? or(ilike(enquiries.name, `%${search}%`), ilike(enquiries.company, `%${search}%`), ilike(enquiries.email, `%${search}%`)) : undefined);
  const [items, [count], [unread]] = await Promise.all([
    db.select().from(enquiries).where(where).orderBy(desc(enquiries.createdAt), desc(enquiries.id)).limit(25).offset((Math.floor(page) - 1) * 25),
    db.select({ total: sql<number>`count(*)::int` }).from(enquiries).where(where),
    db.select({ total: sql<number>`count(*)::int` }).from(enquiries).where(eq(enquiries.status, 'new')),
  ]);
  return NextResponse.json({ items, total: count.total, newCount: unread.total }, { headers: { 'Cache-Control': 'no-store' } });
}
