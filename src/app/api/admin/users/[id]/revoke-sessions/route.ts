import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '@/db';
import { sessions, users } from '@/db/schema';
import { AuthService } from '@/services/auth';
import { AuditService } from '@/services/audit';

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await AuthService.getSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 });
  if (!AuthService.hasPermission(session.role, 'manage_users')) {
    return NextResponse.json({ error: 'Forbidden: Administrator access required.' }, { status: 403 });
  }

  try {
    const { id } = await params;
    const body = await req.json();
    const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
    if (reason.length < 5 || reason.length > 500) {
      return NextResponse.json({ error: 'Provide an audit reason between 5 and 500 characters.' }, { status: 400 });
    }
    const [target] = await db.select({ id: users.id, username: users.username }).from(users).where(eq(users.id, id)).limit(1);
    if (!target) return NextResponse.json({ error: 'User account not found.' }, { status: 404 });

    const revoked = await db.delete(sessions).where(eq(sessions.userId, id)).returning({ id: sessions.id });
    await AuditService.log({
      actorId: session.userId,
      actorName: session.fullName,
      action: 'USER_SESSIONS_REVOKED',
      entityType: 'users',
      entityId: id,
      newValues: { revokedSessionCount: revoked.length },
      reason,
    });

    return NextResponse.json({
      success: true,
      revokedSessionCount: revoked.length,
      message: revoked.length === 1 ? '1 active session revoked.' : `${revoked.length} active sessions revoked.`,
    });
  } catch (error) {
    console.error('[Session Revocation Error]', error);
    return NextResponse.json({ error: 'Failed to revoke sessions.' }, { status: 500 });
  }
}
