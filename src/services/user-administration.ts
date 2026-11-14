import crypto from 'crypto';
import type { UserRole } from './auth';

export const USER_ROLES = [
  'owner_admin',
  'hr_manager',
  'payroll_manager',
  'project_manager',
  'supervisor',
  'accountant',
  'employee',
  'customer_client',
] as const satisfies readonly UserRole[];

export function isUserRole(value: unknown): value is UserRole {
  return typeof value === 'string' && (USER_ROLES as readonly string[]).includes(value);
}

export function normalizeUsername(value: string): string {
  return value.trim().toLowerCase();
}

export function validateUsername(value: string): string | null {
  if (!/^[a-z0-9][a-z0-9._-]{2,49}$/.test(value)) {
    return 'Username must be 3-50 lowercase letters, numbers, dots, underscores, or hyphens.';
  }
  return null;
}

export function validateEmail(value: string | null | undefined): string | null {
  if (!value) return null;
  if (value.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
    return 'Enter a valid email address.';
  }
  return null;
}

export function generateTemporaryPassword(): string {
  return `Dk!${crypto.randomBytes(12).toString('base64url')}7a`;
}

export function wouldRemoveFinalActiveAdmin(params: {
  currentRole: UserRole;
  currentIsActive: boolean;
  nextRole: UserRole;
  nextIsActive: boolean;
  activeAdminCount: number;
}): boolean {
  const currentlyActiveAdmin = params.currentRole === 'owner_admin' && params.currentIsActive;
  const remainsActiveAdmin = params.nextRole === 'owner_admin' && params.nextIsActive;
  return currentlyActiveAdmin && !remainsActiveAdmin && params.activeAdminCount <= 1;
}
