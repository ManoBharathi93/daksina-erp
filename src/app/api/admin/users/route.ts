import { NextRequest, NextResponse } from 'next/server';
import { and, desc, eq, gt, isNull, sql } from 'drizzle-orm';
import { db } from '@/db';
import { auditLogs, customers, employees, sessions, users } from '@/db/schema';
import { AuthService } from '@/services/auth';
import { AuditService } from '@/services/audit';
import {
  generateTemporaryPassword,
  isUserRole,
  normalizeUsername,
  validateEmail,
  validateUsername,
} from '@/services/user-administration';

class UserAdminError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

function databaseErrorCode(error: unknown): string | undefined {
  return typeof error === 'object' && error !== null && 'code' in error
    ? String((error as { code?: unknown }).code)
    : undefined;
}

async function requireAdministrator() {
  const session = await AuthService.getSession();
  if (!session) return { error: NextResponse.json({ error: 'Unauthorized.' }, { status: 401 }) };
  if (!AuthService.hasPermission(session.role, 'manage_users')) {
    return { error: NextResponse.json({ error: 'Forbidden: Administrator access required.' }, { status: 403 }) };
  }
  return { session };
}

export async function GET() {
  const auth = await requireAdministrator();
  if ('error' in auth) return auth.error;

  try {
    const now = new Date();
    const [accountRows, activeSessions, availableEmployees, availableCustomers, history] = await Promise.all([
      db
        .select({
          id: users.id,
          username: users.username,
          email: users.email,
          fullName: users.fullName,
          role: users.role,
          phone: users.phone,
          employeeCode: users.employeeCode,
          isActive: users.isActive,
          mustChangePassword: users.mustChangePassword,
          passwordChangedAt: users.passwordChangedAt,
          createdAt: users.createdAt,
          updatedAt: users.updatedAt,
          employeeId: employees.id,
          employeeName: sql<string | null>`CASE WHEN ${employees.id} IS NULL THEN NULL ELSE ${employees.firstName} || ' ' || ${employees.lastName} END`,
          customerId: customers.id,
          customerName: customers.businessName,
        })
        .from(users)
        .leftJoin(employees, eq(employees.userId, users.id))
        .leftJoin(customers, eq(customers.portalUserId, users.id))
        .where(isNull(users.archivedAt))
        .orderBy(users.fullName),
      db
        .select({ userId: sessions.userId, count: sql<number>`count(*)::int` })
        .from(sessions)
        .where(gt(sessions.expiresAt, now))
        .groupBy(sessions.userId),
      db
        .select({
          id: employees.id,
          employeeCode: employees.employeeCode,
          name: sql<string>`${employees.firstName} || ' ' || ${employees.lastName}`,
          designation: employees.designation,
        })
        .from(employees)
        .where(isNull(employees.userId))
        .orderBy(employees.employeeCode),
      db
        .select({ id: customers.id, customerCode: customers.customerCode, name: customers.businessName })
        .from(customers)
        .where(isNull(customers.portalUserId))
        .orderBy(customers.customerCode),
      db
        .select()
        .from(auditLogs)
        .where(eq(auditLogs.entityType, 'users'))
        .orderBy(desc(auditLogs.createdAt))
        .limit(100),
    ]);

    const sessionCountByUser = new Map(activeSessions.map((row) => [row.userId, row.count]));
    return NextResponse.json({
      currentUserId: auth.session.userId,
      users: accountRows.map((row) => ({ ...row, activeSessionCount: sessionCountByUser.get(row.id) || 0 })),
      availableEmployees,
      availableCustomers,
      auditLogs: history,
    });
  } catch (error) {
    console.error('[User Administration List Error]', error);
    return NextResponse.json({ error: 'Failed to retrieve user administration data.' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireAdministrator();
  if ('error' in auth) return auth.error;
  const { session } = auth;

  try {
    const body = await req.json();
    const username = normalizeUsername(typeof body.username === 'string' ? body.username : '');
    const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
    const email = typeof body.email === 'string' && body.email.trim() ? body.email.trim().toLowerCase() : null;
    const phone = typeof body.phone === 'string' && body.phone.trim() ? body.phone.trim() : null;
    const role = body.role;
    const employeeId = typeof body.employeeId === 'string' && body.employeeId ? body.employeeId : null;
    const customerId = typeof body.customerId === 'string' && body.customerId ? body.customerId : null;

    const usernameError = validateUsername(username);
    if (usernameError) throw new UserAdminError(usernameError);
    if (fullName.length < 2 || fullName.length > 120) {
      throw new UserAdminError('Full name must be 2-120 characters.');
    }
    const emailError = validateEmail(email);
    if (emailError) throw new UserAdminError(emailError);
    if (phone && phone.length > 30) throw new UserAdminError('Phone number is too long.');
    if (!isUserRole(role)) throw new UserAdminError('Select a valid role.');
    if (role === 'customer_client' && !customerId) {
      throw new UserAdminError('Customer accounts must be linked to a customer.');
    }
    if (role === 'customer_client' && employeeId) {
      throw new UserAdminError('Customer accounts cannot be linked to employees.');
    }
    if (role !== 'customer_client' && customerId) {
      throw new UserAdminError('Internal accounts cannot be linked to customers.');
    }

    const temporaryPassword = generateTemporaryPassword();
    const passwordHash = await AuthService.hashPassword(temporaryPassword);

    const created = await db.transaction(async (tx) => {
      let linkedEmployeeCode: string | null = null;
      if (employeeId) {
        const [employee] = await tx
          .select({ id: employees.id, userId: employees.userId, employeeCode: employees.employeeCode })
          .from(employees)
          .where(eq(employees.id, employeeId))
          .limit(1);
        if (!employee) throw new UserAdminError('Selected employee was not found.', 404);
        if (employee.userId) throw new UserAdminError('Selected employee already has an account.', 409);
        linkedEmployeeCode = employee.employeeCode;
      }

      if (customerId) {
        const [customer] = await tx
          .select({ id: customers.id, portalUserId: customers.portalUserId })
          .from(customers)
          .where(eq(customers.id, customerId))
          .limit(1);
        if (!customer) throw new UserAdminError('Selected customer was not found.', 404);
        if (customer.portalUserId) throw new UserAdminError('Selected customer already has a portal account.', 409);
      }

      const [newUser] = await tx
        .insert(users)
        .values({
          username,
          email,
          passwordHash,
          fullName,
          role,
          phone,
          employeeCode: linkedEmployeeCode,
          isActive: true,
          mustChangePassword: true,
        })
        .returning({ id: users.id, username: users.username, role: users.role });

      if (employeeId) {
        const linked = await tx
          .update(employees)
          .set({ userId: newUser.id, updatedAt: new Date() })
          .where(and(eq(employees.id, employeeId), isNull(employees.userId)))
          .returning({ id: employees.id });
        if (linked.length !== 1) throw new UserAdminError('Employee account link changed; refresh and try again.', 409);
      }
      if (customerId) {
        const linked = await tx
          .update(customers)
          .set({ portalUserId: newUser.id, updatedAt: new Date() })
          .where(and(eq(customers.id, customerId), isNull(customers.portalUserId)))
          .returning({ id: customers.id });
        if (linked.length !== 1) throw new UserAdminError('Customer portal link changed; refresh and try again.', 409);
      }
      return newUser;
    });

    await AuditService.log({
      actorId: session.userId,
      actorName: session.fullName,
      action: 'USER_ACCOUNT_CREATED',
      entityType: 'users',
      entityId: created.id,
      newValues: { username, fullName, email, phone, role, employeeId, customerId, isActive: true, mustChangePassword: true },
      reason: `Administrator created ${role} account ${username}.`,
    });

    return NextResponse.json({
      success: true,
      message: 'Account created. Copy the one-time credentials now.',
      user: created,
      credentials: { username, temporaryPassword },
    }, { status: 201 });
  } catch (error) {
    if (error instanceof UserAdminError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    if (databaseErrorCode(error) === '23505') {
      return NextResponse.json({ error: 'Username, email, or employee link is already in use.' }, { status: 409 });
    }
    console.error('[User Administration Create Error]', error);
    return NextResponse.json({ error: 'Failed to create account.' }, { status: 500 });
  }
}
