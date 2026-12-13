import { employees } from '@/db/schema';
import type { UserSession } from './auth';
import { canAccessEmployee } from './project-scope';

type Employee = typeof employees.$inferSelect;

export async function canManageEmployeeFile(session: UserSession, employee: Employee): Promise<boolean> {
  if (session.role === 'owner_admin' || session.role === 'hr_manager') return true;
  if (session.role !== 'project_manager') return false;

  return canAccessEmployee(session, employee);
}
