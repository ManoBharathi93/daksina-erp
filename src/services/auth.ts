import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { db } from '../db';
import { users, sessions, employees, projectStaffAssignments } from '../db/schema';
import { eq, or, and, gt, lt } from 'drizzle-orm';
import { cookies } from 'next/headers';
import { authenticator } from 'otplib';

export type UserRole =
  | 'owner_admin'
  | 'hr_manager'
  | 'payroll_manager'
  | 'project_manager'
  | 'supervisor'
  | 'accountant'
  | 'employee'
  | 'customer_client';

export interface UserSession {
  userId: string;
  username: string;
  fullName: string;
  role: UserRole;
  employeeCode?: string | null;
  employeeId?: string | null;
  assignedSite?: string | null;
  assignedProjectIds?: string[];
  mfaEnabled: boolean;
  mustChangePassword: boolean;
}

export const SESSION_COOKIE_NAME = 'daksina_session';
const SESSION_MAX_AGE_SECONDS = 7 * 24 * 60 * 60; // 7 days

export class AuthService {
  private static sessionDigest(token: string): string {
    return crypto.createHash('sha256').update(token).digest('hex');
  }

  /**
   * Hashes a password using bcrypt with salt rounds 12
   */
  public static async hashPassword(password: string): Promise<string> {
    return bcrypt.hash(password, 12);
  }

  /**
   * Authenticates a user by username, employee code, or email
   */
  public static async authenticate(
    identifier: string,
    passwordPlain: string
  ): Promise<{ success: boolean; user?: typeof users.$inferSelect; error?: string }> {
    const cleanId = identifier.trim();

    // Frontline employees sign in via username or employeeCode
    const [user] = await db
      .select()
      .from(users)
      .where(
        and(
          eq(users.isActive, true),
          or(
            eq(users.username, cleanId),
            eq(users.employeeCode, cleanId),
            eq(users.email, cleanId)
          )
        )
      )
      .limit(1);

    if (!user) {
      return { success: false, error: 'Invalid credentials or inactive account.' };
    }

    const isMatch = await bcrypt.compare(passwordPlain, user.passwordHash);
    if (!isMatch) {
      return { success: false, error: 'Invalid credentials or inactive account.' };
    }

    return { success: true, user };
  }

  /**
   * Creates an authenticated server session in PostgreSQL and sets the secure cookie
   */
  public static async createSession(
    userId: string,
    ipAddress?: string,
    userAgent?: string
  ): Promise<string> {
    const sessionToken = crypto.randomBytes(32).toString('hex');
    const sessionId = this.sessionDigest(sessionToken);
    const expiresAt = new Date(Date.now() + SESSION_MAX_AGE_SECONDS * 1000);

    await db.delete(sessions).where(lt(sessions.expiresAt, new Date()));
    await db.insert(sessions).values({
      id: sessionId,
      userId,
      expiresAt,
      ipAddress: ipAddress || null,
      userAgent: userAgent || null,
    });

    const cookieStore = await cookies();
    cookieStore.set(SESSION_COOKIE_NAME, sessionToken, {
      httpOnly: true,
      // Public deployments terminate HTTPS at the packaged gateway. Local/LAN
      // HTTP explicitly opts out so authentication works without weakening the
      // public default.
      secure: process.env.SESSION_COOKIE_SECURE !== 'false',
      sameSite: 'lax',
      path: '/',
      maxAge: SESSION_MAX_AGE_SECONDS,
    });

    return sessionToken;
  }

  /**
   * Validates the active session from HTTP-only cookies
   */
  public static async getSession(): Promise<UserSession | null> {
    try {
      const cookieStore = await cookies();
      const sessionToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;

      if (!sessionToken) return null;

      const now = new Date();
      const result = await db
        .select({
          session: sessions,
          user: users,
          employee: employees,
        })
        .from(sessions)
        .innerJoin(users, eq(sessions.userId, users.id))
        .leftJoin(employees, eq(users.id, employees.userId))
        .where(and(eq(sessions.id, this.sessionDigest(sessionToken)), gt(sessions.expiresAt, now)))
        .limit(1);

      if (!result || result.length === 0) {
        return null;
      }

      const { user, employee } = result[0];

      if (!user.isActive) return null;

      const assignedProjectIds = user.role === 'supervisor'
        ? (await db.select({ projectId: projectStaffAssignments.projectId }).from(projectStaffAssignments).where(eq(projectStaffAssignments.userId, user.id))).map(row => row.projectId)
        : [];

      return {
        userId: user.id,
        username: user.username,
        fullName: user.fullName,
        role: user.role as UserRole,
        employeeCode: user.employeeCode,
        employeeId: employee?.id || null,
        assignedSite: employee?.assignedSite || null,
        assignedProjectIds,
        mfaEnabled: user.mfaEnabled,
        mustChangePassword: user.mustChangePassword,
      };
    } catch {
      return null;
    }
  }

  /**
   * Destroys current session and clears cookies
   */
  public static async destroySession(): Promise<void> {
    try {
      const cookieStore = await cookies();
      const sessionToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
      if (sessionToken) {
        await db.delete(sessions).where(eq(sessions.id, this.sessionDigest(sessionToken)));
      }
      cookieStore.delete(SESSION_COOKIE_NAME);
    } catch {
      // Ignored during logout cleanup
    }
  }

  /**
   * Fine-grained Role-Based Access Control (RBAC) Permissions
   */
  public static hasPermission(
    role: UserRole,
    action:
      | 'view_dashboard'
      | 'manage_employees'
      | 'view_employees'
      | 'mark_attendance'
      | 'review_attendance'
      | 'request_leave'
      | 'approve_leave'
      | 'view_payroll'
      | 'calculate_payroll'
      | 'approve_payroll'
      | 'pay_salary'
      | 'close_payroll'
      | 'manage_projects'
      | 'revise_budget'
      | 'approve_expenses'
      | 'manage_invoices'
      | 'record_receipts'
      | 'view_audit_logs'
      | 'manage_retention'
      | 'manage_users'
  ): boolean {
    const permissions: Record<UserRole, Set<string>> = {
      owner_admin: new Set([
        'view_dashboard',
        'manage_employees',
        'view_employees',
        'mark_attendance',
        'review_attendance',
        'request_leave',
        'approve_leave',
        'view_payroll',
        'calculate_payroll',
        'approve_payroll',
        'pay_salary',
        'close_payroll',
        'manage_projects',
        'revise_budget',
        'approve_expenses',
        'manage_invoices',
        'record_receipts',
        'view_audit_logs',
        'manage_retention',
        'manage_users',
      ]),
      hr_manager: new Set([
        'manage_employees',
        'view_employees',
        'mark_attendance',
        'review_attendance',
        'request_leave',
        'approve_leave',
        'view_payroll',
        'calculate_payroll',
      ]),
      payroll_manager: new Set([
        'view_employees',
        'mark_attendance',
        'request_leave',
        'view_payroll',
        'calculate_payroll',
        'approve_payroll',
        'pay_salary',
        'close_payroll',
      ]),
      project_manager: new Set([
        'view_employees',
        'mark_attendance',
        'request_leave',
        'approve_leave',
        'manage_projects',
        'approve_expenses',
        'view_dashboard',
      ]),
      supervisor: new Set([
        'view_employees',
        'mark_attendance',
        'review_attendance',
        'request_leave',
        'approve_leave',
      ]),
      accountant: new Set([
        'view_dashboard',
        'view_payroll',
        'pay_salary',
        'manage_invoices',
        'record_receipts',
        'approve_expenses',
      ]),
      employee: new Set(['mark_attendance', 'request_leave']),
      // Customer accounts are read-only. Project visibility is enforced by the
      // customer-to-portal-user link in the project APIs.
      customer_client: new Set(),
    };

    return permissions[role]?.has(action) || false;
  }

  /**
   * Multi-Factor Authentication Helpers
   */
  public static generateMfaSecret(username: string): { secret: string; otpAuthUrl: string } {
    const secret = authenticator.generateSecret();
    const otpAuthUrl = authenticator.keyuri(username, 'Daksina Techno Fab', secret);
    return { secret, otpAuthUrl };
  }

  public static verifyMfaToken(token: string, secret: string): boolean {
    return authenticator.verify({ token, secret });
  }
}
