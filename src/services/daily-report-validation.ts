import { z } from "zod";

export const reportDateSchema = z.iso.date();
const workItem = z.object({
  name: z.string().trim().min(1).max(160),
  quantity: z.number().positive().max(1000000),
  unit: z.string().trim().min(1).max(24),
  location: z.string().trim().max(120).default(""),
  sourceTaskId: z.uuid().optional(),
  hasCompletionPhoto: z.boolean().optional(),
});
const countItem = z.object({
  name: z.string().trim().min(1).max(100),
  quantity: z.number().int().nonnegative().max(10000),
});
const usageItem = z.object({
  name: z.string().trim().min(1).max(120),
  quantity: z.number().nonnegative().max(1000000),
  unit: z.string().trim().min(1).max(24),
});

export const reportInput = z
  .object({
    projectId: z.uuid(),
    reportDate: reportDateSchema,
    status: z.enum(["draft", "submitted"]),
    workItems: z.array(workItem).max(30),
    manpower: z.array(countItem).max(30),
    equipment: z.array(usageItem).max(30),
    materials: z.array(usageItem).max(30),
    dieselLitres: z.number().nonnegative().max(1000000),
    delays: z.string().trim().max(4000),
    safetyNotes: z.string().trim().max(4000),
    nextWork: z.string().trim().max(4000),
  })
  .refine((value) => value.status === "draft" || value.workItems.length > 0, {
    message: "Add at least one completed work item before submitting.",
  });
