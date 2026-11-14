import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '@/db';
import { sessions, users } from '@/db/schema';
import { AuthService } from '@/services/auth';
import { AuditService } from '@/services/audit';
import { generateTemporaryPassword } from '@/services/user-administration';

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

    const temporaryPassword = generateTemporaryPassword();
    const passwordHash = await AuthService.hashPassword(temporaryPassword);
    const target = await db.transaction(async (tx) => {
      const [updated] = await tx
        .update(users)
        .set({
          passwordHash,
          mustChangePassword: true,
          passwordChangedAt: null,
          updatedAt: new Date(),
        })
        .where(eq(users.id, id))
        .returning({ id: users.id, username: users.username, fullName: users.fullName, isActive: users.isActive });
      if (!updated) return null;
      await tx.delete(sessions).where(eq(sessions.userId, id));
      return updated;
    });
    if (!target) return NextResponse.json({ error: 'User account not found.' }, { status: 404 });

    await AuditService.log({
      actorId: session.userId,
      actorName: session.fullName,
      action: 'USER_PASSWORD_RESET',
      entityType: 'users',
      entityId: id,
      newValues: { mustChangePassword: true, sessionsRevoked: true },
      reason,
    });

    return NextResponse.json({
      success: true,
      message: target.isActive
        ? 'Password reset. Copy the temporary password now.'
        : 'Password reset, but the account remains inactive.',
      credentials: { username: target.username, temporaryPassword },
    });
  } catch (error) {
    console.error('[Administrator Password Reset Error]', error);
    return NextResponse.json({ error: 'Failed to reset password.' }, { status: 500 });
  }
}
