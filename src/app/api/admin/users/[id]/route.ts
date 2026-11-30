import { NextRequest, NextResponse } from 'next/server';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { db } from '@/db';
import { customers, employees, sessions, users } from '@/db/schema';
import { AuthService, type UserRole } from '@/services/auth';
import { AuditService } from '@/services/audit';
import {
  isUserRole,
  validateEmail,
  wouldRemoveFinalActiveAdmin,
} from '@/services/user-administration';

class UserUpdateError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

function databaseErrorCode(error: unknown): string | undefined {
  return typeof error === 'object' && error !== null && 'code' in error
    ? String((error as { code?: unknown }).code)
    : undefined;
}

export async function PATCH(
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
    const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
    const email = typeof body.email === 'string' && body.email.trim() ? body.email.trim().toLowerCase() : null;
    const phone = typeof body.phone === 'string' && body.phone.trim() ? body.phone.trim() : null;
    const role = body.role;
    const isActive = body.isActive;
    const mustChangePassword = body.mustChangePassword;
    const employeeId = typeof body.employeeId === 'string' && body.employeeId ? body.employeeId : null;
    const customerId = typeof body.customerId === 'string' && body.customerId ? body.customerId : null;
    const reason = typeof body.reason === 'string' ? body.reason.trim() : '';

    if (fullName.length < 2 || fullName.length > 120) throw new UserUpdateError('Full name must be 2-120 characters.');
    const emailError = validateEmail(email);
    if (emailError) throw new UserUpdateError(emailError);
    if (phone && phone.length > 30) throw new UserUpdateError('Phone number is too long.');
    if (!isUserRole(role)) throw new UserUpdateError('Select a valid role.');
    if (typeof isActive !== 'boolean' || typeof mustChangePassword !== 'boolean') {
      throw new UserUpdateError('Active and forced-password-change states are required.');
    }
    if (reason.length < 5 || reason.length > 500) {
      throw new UserUpdateError('Provide an audit reason between 5 and 500 characters.');
    }
    if (role === 'customer_client' && !customerId) {
      throw new UserUpdateError('Customer accounts must be linked to a customer.');
    }
    if (role === 'customer_client' && employeeId) {
      throw new UserUpdateError('Customer accounts cannot be linked to employees.');
    }
    if (role !== 'customer_client' && customerId) {
      throw new UserUpdateError('Internal accounts cannot be linked to customers.');
    }

    const result = await db.transaction(async (tx) => {
      // Serialize role/deactivation changes so two concurrent requests cannot
      // both believe another active owner administrator will remain.
      await tx.execute(sql`SELECT pg_advisory_xact_lock(1948301)`);

      const [existing] = await tx.select().from(users).where(eq(users.id, id)).limit(1);
      if (!existing || existing.archivedAt) throw new UserUpdateError('User account not found.', 404);

      if (id === session.userId && (role !== 'owner_admin' || !isActive)) {
        throw new UserUpdateError('You cannot demote or deactivate your own signed-in administrator account.', 409);
      }

      const [adminCountRow] = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(users)
        .where(and(eq(users.role, 'owner_admin'), eq(users.isActive, true), isNull(users.archivedAt)));
      if (wouldRemoveFinalActiveAdmin({
        currentRole: existing.role as UserRole,
        currentIsActive: existing.isActive,
        nextRole: role,
        nextIsActive: isActive,
        activeAdminCount: adminCountRow?.count || 0,
      })) {
        throw new UserUpdateError('The final active owner administrator cannot be demoted or deactivated.', 409);
      }

      let linkedEmployeeCode: string | null = null;
      if (employeeId) {
        const [employee] = await tx
          .select({ id: employees.id, userId: employees.userId, employeeCode: employees.employeeCode })
          .from(employees)
          .where(eq(employees.id, employeeId))
          .limit(1);
        if (!employee) throw new UserUpdateError('Selected employee was not found.', 404);
        if (employee.userId && employee.userId !== id) throw new UserUpdateError('Selected employee already has an account.', 409);
        linkedEmployeeCode = employee.employeeCode;
      }

      if (customerId) {
        const [customer] = await tx
          .select({ id: customers.id, portalUserId: customers.portalUserId })
          .from(customers)
          .where(eq(customers.id, customerId))
          .limit(1);
        if (!customer) throw new UserUpdateError('Selected customer was not found.', 404);
        if (customer.portalUserId && customer.portalUserId !== id) {
          throw new UserUpdateError('Selected customer already has a portal account.', 409);
        }
      }

      const securityStateChanged = existing.role !== role
        || existing.isActive !== isActive
        || (!existing.mustChangePassword && mustChangePassword);

      await tx.update(employees).set({ userId: null, updatedAt: new Date() }).where(eq(employees.userId, id));
      await tx.update(customers).set({ portalUserId: null, updatedAt: new Date() }).where(eq(customers.portalUserId, id));

      if (employeeId) {
        const linked = await tx
          .update(employees)
          .set({ userId: id, updatedAt: new Date() })
          .where(and(eq(employees.id, employeeId), isNull(employees.userId)))
          .returning({ id: employees.id });
        if (linked.length !== 1) throw new UserUpdateError('Employee account link changed; refresh and try again.', 409);
      }
      if (customerId) {
        const linked = await tx
          .update(customers)
          .set({ portalUserId: id, updatedAt: new Date() })
          .where(and(eq(customers.id, customerId), isNull(customers.portalUserId)))
          .returning({ id: customers.id });
        if (linked.length !== 1) throw new UserUpdateError('Customer portal link changed; refresh and try again.', 409);
      }

      const [updated] = await tx
        .update(users)
        .set({
          fullName,
          email,
          phone,
          role,
          isActive,
          mustChangePassword,
          employeeCode: linkedEmployeeCode,
          updatedAt: new Date(),
        })
        .where(eq(users.id, id))
        .returning({
          id: users.id,
          username: users.username,
          fullName: users.fullName,
          role: users.role,
          isActive: users.isActive,
          mustChangePassword: users.mustChangePassword,
        });

      if (securityStateChanged) await tx.delete(sessions).where(eq(sessions.userId, id));
      return { existing, updated, securityStateChanged };
    });

    await AuditService.log({
      actorId: session.userId,
      actorName: session.fullName,
      action: 'USER_ACCOUNT_UPDATED',
      entityType: 'users',
      entityId: id,
      oldValues: {
        fullName: result.existing.fullName,
        email: result.existing.email,
        phone: result.existing.phone,
        role: result.existing.role,
        isActive: result.existing.isActive,
        mustChangePassword: result.existing.mustChangePassword,
      },
      newValues: { fullName, email, phone, role, isActive, mustChangePassword, employeeId, customerId },
      reason,
    });

    return NextResponse.json({
      success: true,
      user: result.updated,
      sessionsRevoked: result.securityStateChanged,
      message: result.securityStateChanged
        ? 'Account updated and active sessions revoked.'
        : 'Account updated.',
    });
  } catch (error) {
    if (error instanceof UserUpdateError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    if (databaseErrorCode(error) === '23505') {
      return NextResponse.json({ error: 'Email or employee link is already assigned to another account.' }, { status: 409 });
    }
    console.error('[User Administration Update Error]', error);
    return NextResponse.json({ error: 'Failed to update account.' }, { status: 500 });
  }
}

export async function DELETE(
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
      throw new UserUpdateError('Provide an audit reason between 5 and 500 characters.');
    }
    if (id === session.userId) {
      throw new UserUpdateError('You cannot remove your own signed-in administrator account.', 409);
    }

    const archived = await db.transaction(async (tx) => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(1948301)`);
      const [target] = await tx.select({ id: users.id, username: users.username, role: users.role, isActive: users.isActive, archivedAt: users.archivedAt })
        .from(users).where(eq(users.id, id)).limit(1);
      if (!target || target.archivedAt) throw new UserUpdateError('User account not found.', 404);

      if (target.role === 'owner_admin' && target.isActive) {
        const [countRow] = await tx.select({ count: sql<number>`count(*)::int` }).from(users)
          .where(and(eq(users.role, 'owner_admin'), eq(users.isActive, true), isNull(users.archivedAt)));
        if ((countRow?.count || 0) <= 1) {
          throw new UserUpdateError('The final active owner administrator cannot be removed.', 409);
        }
      }

      await tx.delete(sessions).where(eq(sessions.userId, id));
      await tx.update(employees).set({ userId: null, updatedAt: new Date() }).where(eq(employees.userId, id));
      await tx.update(customers).set({ portalUserId: null, updatedAt: new Date() }).where(eq(customers.portalUserId, id));
      await tx.update(users).set({
        isActive: false,
        archivedAt: new Date(),
        username: `archived-${id}`,
        email: null,
        employeeCode: null,
        phone: null,
        updatedAt: new Date(),
      }).where(eq(users.id, id));
      return target;
    });

    await AuditService.log({
      actorId: session.userId,
      actorName: session.fullName,
      action: 'USER_ACCOUNT_ARCHIVED',
      entityType: 'users',
      entityId: id,
      oldValues: { username: archived.username, role: archived.role, isActive: archived.isActive },
      newValues: { archived: true, sessionsRevoked: true, profilesUnlinked: true },
      reason,
    });
    return NextResponse.json({ success: true, message: `Account ${archived.username} removed from the directory. Sessions were revoked; linked records and audit history were retained.` });
  } catch (error) {
    if (error instanceof UserUpdateError) return NextResponse.json({ error: error.message }, { status: error.status });
    console.error('[User Administration Archive Error]', error);
    return NextResponse.json({ error: 'Failed to remove account.' }, { status: 500 });
  }
}
