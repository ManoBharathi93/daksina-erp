import { describe, expect, it } from 'vitest';
import { guidesForRole, portalGuides } from '../src/services/portal-guides';

describe('role-specific portal guides', () => {
  it('keeps every guide together for administrators', () => {
    expect(guidesForRole('owner_admin')).toEqual(portalGuides);
  });
  it('limits customers to project viewing and their own account help', () => {
    expect(guidesForRole('customer_client').map(g => g.id)).toEqual(['customer', 'password']);
  });
  it('gives employees self-service guidance rather than team administration', () => {
    expect(guidesForRole('employee').map(g => g.id)).toEqual(['own-attendance', 'leave-request', 'password']);
  });
  it('separates operational responsibilities', () => {
    expect(guidesForRole('supervisor').map(g => g.id)).toEqual(['project-consumables', 'transportation', 'site-employees', 'team-attendance', 'attendance-review', 'leave-review', 'daily-tasks', 'daily-reports', 'password']);
    expect(guidesForRole('accountant').map(g => g.id)).toEqual(['customer-po-register', 'invoice-register', 'workshop-power', 'transportation', 'finance', 'password']);
    expect(guidesForRole('project_manager').map(g => g.id)).toEqual(['employee-profile-files', 'employee-pay', 'customer-po-register', 'workshop-stock', 'project-consumables', 'transportation', 'record-corrections', 'labour-costs', 'site-employees', 'own-attendance', 'leave-review', 'projects', 'daily-tasks', 'daily-reports', 'password']);
    expect(guidesForRole('hr_manager').some(g => g.id === 'employees')).toBe(true);
    expect(guidesForRole('payroll_manager').some(g => g.id === 'payroll')).toBe(true);
  });
});
