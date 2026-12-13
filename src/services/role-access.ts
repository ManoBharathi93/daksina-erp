import { and, eq } from 'drizzle-orm';
import { db } from '@/db';
import { rolePermissions } from '@/db/schema';
import type { UserRole, UserSession } from './auth';

export const accessModules = [
  { id: 'employees', label: 'Employees', description: 'Read employee profiles, add workers, and update employee details' },
  { id: 'attendance', label: 'Attendance', description: 'Read attendance, mark check-ins, review flagged entries' },
  { id: 'daily_reports', label: 'Daily reports', description: 'Read, file and correct project reports' },
  { id: 'project_tasks', label: 'Daily tasks', description: 'Read, assign and update project tasks' },
  { id: 'daily_expenses', label: 'Daily expenses', description: 'Read, record and correct project expenses; approval stays with administrators' },
] as const;
export type AccessModule = typeof accessModules[number]['id'];
export type AccessOperation = 'read' | 'create' | 'update';
export type AccessFlags = { read: boolean; create: boolean; update: boolean };
export const configurableRoles: UserRole[] = ['hr_manager', 'payroll_manager', 'project_manager', 'supervisor', 'accountant'];

const defaults: Record<AccessModule, Partial<Record<UserRole, AccessFlags>>> = {
  employees: {
    hr_manager: { read: true, create: true, update: true },
    payroll_manager: { read: true, create: false, update: false },
    project_manager: { read: true, create: true, update: true },
    supervisor: { read: true, create: true, update: false },
  },
  attendance: {
    hr_manager: { read: true, create: true, update: true },
    payroll_manager: { read: false, create: true, update: false },
    project_manager: { read: false, create: true, update: false },
    supervisor: { read: true, create: true, update: true },
  },
  daily_reports: {
    project_manager: { read: true, create: true, update: true },
    supervisor: { read: true, create: true, update: true },
  },
  project_tasks: {
    project_manager: { read: true, create: true, update: true },
    supervisor: { read: true, create: true, update: true },
  },
  daily_expenses: {},
};
const none: AccessFlags = { read: false, create: false, update: false };
export function defaultAccess(role: UserRole, module: AccessModule): AccessFlags {
  return role === 'owner_admin' ? { read: true, create: true, update: true } : defaults[module][role] || none;
}

export async function roleAccess(role: UserRole, module: AccessModule): Promise<AccessFlags> {
  if (role === 'owner_admin') return defaultAccess(role, module);
  // Customer and employee access remains self-service and cannot be expanded to company records.
  if (!configurableRoles.includes(role)) return none;
  const [row] = await db.select().from(rolePermissions)
    .where(and(eq(rolePermissions.role, role), eq(rolePermissions.module, module))).limit(1);
  return row ? { read: row.canRead, create: row.canCreate, update: row.canUpdate } : defaultAccess(role, module);
}

export async function canAccess(session: UserSession, module: AccessModule, operation: AccessOperation): Promise<boolean> {
  if (session.role === 'owner_admin') return true;
  return (await roleAccess(session.role, module))[operation];
}
