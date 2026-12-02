import { db } from '@/db';
import { projects } from '@/db/schema';
import { eq } from 'drizzle-orm';
import type { UserSession } from './auth';

export const labourCategories = { labour_transport: 'Labour transport', labour_room_rent: 'Labour room rent' } as const;
export type LabourCategory = keyof typeof labourCategories;
export function isLabourCategory(value: string): value is LabourCategory { return Object.hasOwn(labourCategories, value); }
export function validLabourMonth(value: string) { if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) throw new Error('Choose a valid month.'); return `${value}-01`; }
export async function canManageLabourProject(session: UserSession, projectId: string) {
  const [project] = await db.select({ id: projects.id, projectManagerId: projects.projectManagerId, siteLocation: projects.siteLocation }).from(projects).where(eq(projects.id, projectId)).limit(1);
  if (!project) return false;
  return session.role === 'owner_admin' || (session.role === 'project_manager' && (project.projectManagerId === session.userId || (session.assignedSite && session.assignedSite.trim().toLowerCase() === project.siteLocation.trim().toLowerCase())));
}
