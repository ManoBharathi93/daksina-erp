import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { AuthService } from '@/services/auth';
import { db } from '@/db';
import { getStorageProvider } from '@/services/storage';
import { GET } from '@/app/api/attendance/[id]/photo/route';
import { canAccess } from '@/services/role-access';

vi.mock('@/services/auth', () => ({ AuthService: { getSession: vi.fn() } }));
vi.mock('@/db', () => ({ db: { select: vi.fn() } }));
vi.mock('@/services/storage', () => ({ getStorageProvider: vi.fn() }));
vi.mock('@/services/role-access', () => ({ canAccess: vi.fn() }));

const recordId = 'd31323c1-7a2b-4dfa-9e83-d596519374d3';
const request = () => new NextRequest(`http://localhost/api/attendance/${recordId}/photo`);
const params = { params: Promise.resolve({ id: recordId }) };

describe('attendance photo access', () => {
  beforeEach(() => vi.clearAllMocks());

  it('requires sign-in and rejects roles without attendance read access before reading storage', async () => {
    vi.mocked(AuthService.getSession).mockResolvedValueOnce(null);
    expect((await GET(request(), params)).status).toBe(401);
    vi.mocked(AuthService.getSession).mockResolvedValueOnce({ role: 'project_manager' } as any);
    vi.mocked(canAccess).mockResolvedValueOnce(false);
    expect((await GET(request(), params)).status).toBe(403);
    expect(db.select).not.toHaveBeenCalled();
    expect(getStorageProvider).not.toHaveBeenCalled();
  });

  it('serves the private photo to an administrator with no-store headers', async () => {
    vi.mocked(AuthService.getSession).mockResolvedValue({ role: 'owner_admin' } as any);
    vi.mocked(canAccess).mockResolvedValue(true);
    const limit = vi.fn().mockResolvedValue([{ photoStorageKey: 'attendance/example.jpg' }]);
    vi.mocked(db.select).mockReturnValue({ from: () => ({ innerJoin: () => ({ where: () => ({ limit }) }) }) } as any);
    const readFile = vi.fn().mockResolvedValue({ buffer: Buffer.from([0xff, 0xd8, 0xff]) });
    vi.mocked(getStorageProvider).mockReturnValue({ exists: vi.fn().mockResolvedValue(true), readFile } as any);

    const response = await GET(request(), params);
    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Type')).toBe('image/jpeg');
    expect(response.headers.get('Cache-Control')).toBe('private, no-store');
    expect(readFile).toHaveBeenCalledWith('attendance/example.jpg');
    expect([...new Uint8Array(await response.arrayBuffer())]).toEqual([0xff, 0xd8, 0xff]);
  });
});
