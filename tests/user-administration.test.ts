import { describe, expect, it } from 'vitest';
import {
  generateTemporaryPassword,
  isUserRole,
  normalizeUsername,
  validateEmail,
  validateUsername,
  wouldRemoveFinalActiveAdmin,
} from '@/services/user-administration';

describe('user administration policy', () => {
  it('accepts only supported roles', () => {
    expect(isUserRole('owner_admin')).toBe(true);
    expect(isUserRole('customer_client')).toBe(true);
    expect(isUserRole('super_admin')).toBe(false);
  });

  it('normalizes and validates usernames', () => {
    expect(normalizeUsername('  HR.Manager ')).toBe('hr.manager');
    expect(validateUsername('hr.manager')).toBeNull();
    expect(validateUsername('x')).toBeTruthy();
    expect(validateUsername('bad name')).toBeTruthy();
  });

  it('validates optional email addresses', () => {
    expect(validateEmail('person@example.com')).toBeNull();
    expect(validateEmail('')).toBeNull();
    expect(validateEmail('invalid')).toBeTruthy();
  });

  it('generates passwords that satisfy the application policy', () => {
    const password = generateTemporaryPassword();
    expect(password.length).toBeGreaterThanOrEqual(12);
    expect(password).toMatch(/[A-Z]/);
    expect(password).toMatch(/[a-z]/);
    expect(password).toMatch(/\d/);
    expect(password).toMatch(/[^A-Za-z0-9]/);
  });

  it('blocks removal of the final active owner administrator', () => {
    expect(wouldRemoveFinalActiveAdmin({
      currentRole: 'owner_admin', currentIsActive: true,
      nextRole: 'supervisor', nextIsActive: true, activeAdminCount: 1,
    })).toBe(true);
    expect(wouldRemoveFinalActiveAdmin({
      currentRole: 'owner_admin', currentIsActive: true,
      nextRole: 'supervisor', nextIsActive: true, activeAdminCount: 2,
    })).toBe(false);
  });
});
