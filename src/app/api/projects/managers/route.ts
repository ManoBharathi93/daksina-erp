import { NextResponse } from 'next/server';
import { and, eq, isNull } from 'drizzle-orm';
import { db } from '@/db';
import { users } from '@/db/schema';
import { AuthService } from '@/services/auth';

export async function GET() {
  const session = await AuthService.getSession();
  if (!session) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });
  if (session.role !== 'owner_admin') return NextResponse.json({ error: 'Access denied.' }, { status: 403 });
  const managers = await db.select({ id: users.id, fullName: users.fullName, username: users.username }).from(users)
    .where(and(eq(users.role, 'project_manager'), eq(users.isActive, true), isNull(users.archivedAt)));
  return NextResponse.json({ managers });
}
