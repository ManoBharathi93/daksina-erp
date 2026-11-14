import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '@/db';
import { sessions, users } from '@/db/schema';
import { AuthService } from '@/services/auth';
import { AuditService } from '@/services/audit';

function passwordError(password: string): string | null {
  if (password.length < 12) return 'New password must be at least 12 characters.';
  if (!/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/\d/.test(password) || !/[^A-Za-z0-9]/.test(password)) {
    return 'New password must include uppercase, lowercase, number, and special characters.';
  }
  return null;
}

export async function POST(req: NextRequest) {
  const session = await AuthService.getSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 });
  const { currentPassword, newPassword, confirmPassword } = await req.json();
  if (typeof currentPassword !== 'string' || typeof newPassword !== 'string' || typeof confirmPassword !== 'string') {
    return NextResponse.json({ error: 'Current, new, and confirmation passwords are required.' }, { status: 400 });
  }
  if (newPassword !== confirmPassword) return NextResponse.json({ error: 'New passwords do not match.' }, { status: 400 });
  if (newPassword === currentPassword) return NextResponse.json({ error: 'New password must be different.' }, { status: 400 });
  const strengthError = passwordError(newPassword);
  if (strengthError) return NextResponse.json({ error: strengthError }, { status: 400 });

  const auth = await AuthService.authenticate(session.username, currentPassword);
  if (!auth.success) return NextResponse.json({ error: 'Current password is incorrect.' }, { status: 400 });
  const passwordHash = await AuthService.hashPassword(newPassword);
  await db.transaction(async (tx) => {
    await tx.update(users).set({
      passwordHash,
      mustChangePassword: false,
      passwordChangedAt: new Date(),
      updatedAt: new Date(),
    }).where(eq(users.id, session.userId));
    await tx.delete(sessions).where(eq(sessions.userId, session.userId));
  });
  await AuditService.log({
    actorId: session.userId,
    actorName: session.fullName,
    action: 'PASSWORD_CHANGED',
    entityType: 'users',
    entityId: session.userId,
    reason: 'User changed their own password; all active sessions were revoked.',
  });
  await AuthService.destroySession();
  return NextResponse.json({ success: true, message: 'Password changed. Sign in again with the new password.' });
}
