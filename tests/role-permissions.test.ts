import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from '@/services/auth';
import { GET, PUT } from '@/app/api/admin/role-permissions/route';
import { db } from '@/db';
import { defaultAccess, accessModules } from '@/services/role-access';

vi.mock('@/services/auth', () => ({ AuthService: { getSession: vi.fn() } }));
vi.mock('@/db', () => ({ db: { select: vi.fn(), insert: vi.fn() } }));
vi.mock('@/services/audit', () => ({ AuditService: { log: vi.fn() } }));

describe('administrator role permission settings', () => {
  beforeEach(() => vi.clearAllMocks());

  it('offers employee access controls with manager and supervisor creation enabled by default', () => {
    expect(accessModules.some(module => module.id === 'employees')).toBe(true);
    expect(defaultAccess('project_manager', 'employees')).toEqual({ read: true, create: true, update: true });
    expect(defaultAccess('supervisor', 'employees')).toEqual({ read: true, create: true, update: false });
  });

  it('requires sign-in and blocks a non-administrator before accessing settings', async () => {
    vi.mocked(AuthService.getSession).mockResolvedValueOnce(null);
    expect((await GET()).status).toBe(401);
    vi.mocked(AuthService.getSession).mockResolvedValueOnce({ role: 'project_manager' } as any);
    expect((await GET()).status).toBe(403);
    expect(db.select).not.toHaveBeenCalled();
  });

  it('blocks non-administrators from granting themselves access', async () => {
    vi.mocked(AuthService.getSession).mockResolvedValue({ role: 'project_manager' } as any);
    const request = new Request('http://localhost/api/admin/role-permissions', {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: 'project_manager', module: 'daily_expenses', read: true, create: true, update: true, reason: 'Self grant' }),
    });
    expect((await PUT(request)).status).toBe(403);
    expect(db.insert).not.toHaveBeenCalled();
  });

  it('rejects a create grant without read access for a record screen', async () => {
    vi.mocked(AuthService.getSession).mockResolvedValue({ role: 'owner_admin' } as any);
    const request = new Request('http://localhost/api/admin/role-permissions', {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: 'project_manager', module: 'daily_reports', read: false, create: true, update: false, reason: 'Site reports' }),
    });
    expect((await PUT(request)).status).toBe(400);
    expect(db.insert).not.toHaveBeenCalled();
  });
});
