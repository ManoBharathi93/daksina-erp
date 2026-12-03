import { z } from 'zod';

export const taskStatus = z.enum(['planned', 'in_progress', 'done']);
export const createTaskInput = z.object({
  projectId: z.uuid(), employeeId: z.uuid(),
  plannedDate: z.iso.date(),
  title: z.string().trim().min(3).max(160),
  description: z.string().trim().max(2000).default(''),
});
export const updateTaskInput = z.object({
  employeeId: z.uuid().optional(), plannedDate: z.iso.date().optional(),
  title: z.string().trim().min(3).max(160).optional(),
  description: z.string().trim().max(2000).optional(),
  status: taskStatus.optional(),
  completionNote: z.string().trim().max(2000).optional(),
}).refine(value => Object.keys(value).length > 0);
