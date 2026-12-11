import { NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/db';
import { rolePermissions } from '@/db/schema';
import { AuthService } from '@/services/auth';
import { AuditService } from '@/services/audit';
import { accessModules, configurableRoles, defaultAccess, roleAccess } from '@/services/role-access';

const inputSchema = z.object({
  role: z.enum(configurableRoles as [typeof configurableRoles[number], ...typeof configurableRoles[number][]]),
  module: z.enum(accessModules.map(item => item.id) as [typeof accessModules[number]['id'], ...typeof accessModules[number]['id'][]]),
  read: z.boolean(), create: z.boolean(), update: z.boolean(),
  reason: z.string().trim().min(5).max(500),
}).refine(value => value.module === 'attendance' || value.read || (!value.create && !value.update), { message: 'Enable Read before granting Create or Update.' });

export async function GET() {
  const session = await AuthService.getSession();
  if (!session) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });
  if (session.role !== 'owner_admin') return NextResponse.json({ error: 'Administrator access required.' }, { status: 403 });
  const permissions = await Promise.all(configurableRoles.flatMap(role => accessModules.map(async module => ({
    role, module: module.id, ...(await roleAccess(role, module.id)),
  }))));
  return NextResponse.json({ roles: configurableRoles, modules: accessModules, permissions });
}

export async function PUT(request: Request) {
  const session = await AuthService.getSession();
  if (!session) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });
  if (session.role !== 'owner_admin') return NextResponse.json({ error: 'Administrator access required.' }, { status: 403 });
  const parsed = inputSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message || 'Invalid permissions.' }, { status: 400 });
  const { role, module, read, create, update, reason } = parsed.data;
  const oldValues = await roleAccess(role, module);
  await db.insert(rolePermissions).values({ role, module, canRead: read, canCreate: create, canUpdate: update, updatedBy: session.userId })
    .onConflictDoUpdate({ target: [rolePermissions.role, rolePermissions.module], set: { canRead: read, canCreate: create, canUpdate: update, updatedBy: session.userId, updatedAt: new Date() } });
  await AuditService.log({ actorId: session.userId, actorName: session.fullName, action: 'ROLE_PERMISSION_CHANGED', entityType: 'role_permissions', entityId: `${role}:${module}`, reason, oldValues, newValues: { read, create, update } });
  return NextResponse.json({ role, module, read, create, update, default: defaultAccess(role, module) });
}
