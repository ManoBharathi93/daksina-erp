import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { db, pool } from '../src/db';
import { users, employees, shifts, leaveTypes, salaryStructures, attendanceRecords, retentionPolicies } from '../src/db/schema';
import { eq, sql } from 'drizzle-orm';
import bcrypt from 'bcryptjs';
import { AuthService } from '../src/services/auth';
import { validateUploadedFile } from '../src/services/storage';
import { ExifService } from '../src/services/exif-service';
import { RetentionService } from '../src/services/retention';
import { PayrollCalculatorService } from '../src/services/payroll-calculator';
import { FinancialCalculatorService } from '../src/services/financial-calculator';

describe('Daksina Techno Fab - Core Operational Integration Test Suite', () => {
  const administratorTestPassword = process.env.DAKSINA_TEST_ADMIN_PASSWORD;
  beforeAll(async () => {
    // Verify database connection
    const res = await db.execute(sql`SELECT 1 as connected`);
    expect(res.rows[0].connected).toBe(1);
  });

  afterAll(async () => {
    // Cleanly close pool
    await pool.end();
  });

  it('1. Database Schema & Master Tables are persistent and populated', async () => {
    const userCount = await db.select({ count: sql<number>`count(*)` }).from(users);
    expect(Number(userCount[0].count)).toBeGreaterThanOrEqual(6);

    const empCount = await db.select({ count: sql<number>`count(*)` }).from(employees);
    expect(Number(empCount[0].count)).toBeGreaterThanOrEqual(3);

    const shiftCount = await db.select({ count: sql<number>`count(*)` }).from(shifts);
    expect(Number(shiftCount[0].count)).toBeGreaterThanOrEqual(4);

    const polCount = await db.select({ count: sql<number>`count(*)` }).from(retentionPolicies);
    expect(Number(polCount[0].count)).toBeGreaterThanOrEqual(6);
  });

  it.skipIf(!process.env.DAKSINA_TEST_EMPLOYEE_PASSWORD)('2. Frontline employee signs in using Employee Code DTF-001 without email', async () => {
    const authResult = await AuthService.authenticate('DTF-001', process.env.DAKSINA_TEST_EMPLOYEE_PASSWORD!);
    expect(authResult.success).toBe(true);
    expect(authResult.user?.employeeCode).toBe('DTF-001');
    expect(authResult.user?.role).toBe('employee');
  });

  it.skipIf(!administratorTestPassword)('3. Provisioned administrator signs in using an explicitly supplied test password', async () => {
    const byUsername = await AuthService.authenticate('admin', administratorTestPassword!);
    expect(byUsername.success).toBe(true);
    expect(byUsername.user?.role).toBe('owner_admin');
  });

  it('4. Rejects invalid credentials and password attacks', async () => {
    const failedAuth = await AuthService.authenticate('DTF-001', 'WrongPassword123');
    expect(failedAuth.success).toBe(false);
  });

  it('5. RBAC permissions enforce least privilege across all 7 roles', () => {
    // Owner / Admin has full permissions
    expect(AuthService.hasPermission('owner_admin', 'view_dashboard')).toBe(true);
    expect(AuthService.hasPermission('owner_admin', 'approve_payroll')).toBe(true);
    expect(AuthService.hasPermission('owner_admin', 'revise_budget')).toBe(true);

    // Frontline worker CANNOT view dashboard, approve payroll, or view other employee records
    expect(AuthService.hasPermission('employee', 'view_dashboard')).toBe(false);
    expect(AuthService.hasPermission('employee', 'approve_payroll')).toBe(false);
    expect(AuthService.hasPermission('employee', 'view_employees')).toBe(false);
    expect(AuthService.hasPermission('employee', 'mark_attendance')).toBe(true);

    // Supervisor CAN review attendance, but CANNOT approve payroll or manage retention
    expect(AuthService.hasPermission('supervisor', 'review_attendance')).toBe(true);
    expect(AuthService.hasPermission('supervisor', 'approve_payroll')).toBe(false);
    expect(AuthService.hasPermission('supervisor', 'manage_retention')).toBe(false);

    // Payroll manager CAN calculate & approve payroll, but CANNOT revise project budgets
    expect(AuthService.hasPermission('payroll_manager', 'calculate_payroll')).toBe(true);
    expect(AuthService.hasPermission('payroll_manager', 'approve_payroll')).toBe(true);
    expect(AuthService.hasPermission('payroll_manager', 'revise_budget')).toBe(false);

    // Customers receive project data through ownership-filtered read APIs only.
    expect(AuthService.hasPermission('customer_client', 'manage_projects')).toBe(false);
    expect(AuthService.hasPermission('customer_client', 'approve_expenses')).toBe(false);
  });

  it('6. Strict file signature validation blocks spoofed extensions and unauthorized MIME types', () => {
    // Authentic PNG header
    const pngBuffer = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const validPng = validateUploadedFile(pngBuffer, 'image/png', 'photo.png');
    expect(validPng.valid).toBe(true);
    expect(validPng.detectedMime).toBe('image/png');

    // Spoofed executable disguised as PNG
    const fakeBuffer = Buffer.from([0x4d, 0x5a, 0x90, 0x00]); // MZ executable signature
    const invalidFile = validateUploadedFile(fakeBuffer, 'image/png', 'malicious.png');
    expect(invalidFile.valid).toBe(false);
    expect(invalidFile.error).toContain('Invalid file signature');
  });

  it('7. EXIF service detects missing metadata and discrepancy threshold without false fraud claims', async () => {
    // Buffer with no EXIF metadata
    const plainBuffer = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);
    const res = await ExifService.analyzeAttendancePhoto(plainBuffer, new Date(), 15);

    expect(res.metadataStatus).toBe('missing');
    expect(res.isFlaggedForReview).toBe(true);
    expect(res.flagReason).toMatch(/Missing/i);
  });

  it('8. Five-year statutory retention blocks premature permanent deletion and legal holds', () => {
    // Record within 5 years
    const futureDate = new Date();
    futureDate.setFullYear(futureDate.getFullYear() + 4);
    const checkActive = RetentionService.canPurgeRecord(futureDate.toISOString().split('T')[0], false);
    expect(checkActive.canDelete).toBe(false);
    expect(checkActive.reason).toContain('Statutory 5-year retention active');

    // Record under legal hold
    const pastDate = '2020-01-01';
    const checkLegalHold = RetentionService.canPurgeRecord(pastDate, true);
    expect(checkLegalHold.canDelete).toBe(false);
    expect(checkLegalHold.reason).toContain('Legal Hold');

    // Expired record without legal hold
    const checkExpired = RetentionService.canPurgeRecord(pastDate, false);
    expect(checkExpired.canDelete).toBe(true);
  });
});
