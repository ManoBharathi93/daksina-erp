import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { Decimal } from "decimal.js";
import { db } from "@/db";
import { projectExpenses, projects } from "@/db/schema";
import { AuthService } from "@/services/auth";
import { AuditService } from "@/services/audit";

const inputSchema = z.object({
  projectId: z.uuid(), expenseDate: z.iso.date(), category: z.string().trim().min(1).max(100),
  vendorName: z.string().trim().max(160), invoiceReference: z.string().trim().max(160),
  description: z.string().trim().min(1).max(2000),
  taxableAmount: z.string().regex(/^\d+(\.\d{1,2})?$/), taxAmount: z.string().regex(/^\d+(\.\d{1,2})?$/),
  status: z.enum(["pending_approval", "approved", "rejected"]), reason: z.string().trim().min(5).max(500),
});

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await AuthService.getSession();
  if (!session) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  if (session.role !== "owner_admin") return NextResponse.json({ error: "Access denied." }, { status: 403 });
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return NextResponse.json({ error: "Invalid expense." }, { status: 400 });
  const parsed = inputSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Check the fields and enter a correction reason (5–500 characters)." }, { status: 400 });
  const input = parsed.data;
  const taxable = new Decimal(input.taxableAmount), tax = new Decimal(input.taxAmount);
  if (taxable.lte(0) || tax.isNegative() || taxable.plus(tax).gt("999999999999.99"))
    return NextResponse.json({ error: "Enter a positive amount and nonnegative tax." }, { status: 400 });
  const [[existing], [project]] = await Promise.all([
    db.select().from(projectExpenses).where(eq(projectExpenses.id, id)).limit(1),
    db.select({ id: projects.id }).from(projects).where(eq(projects.id, input.projectId)).limit(1),
  ]);
  if (!existing || !project) return NextResponse.json({ error: "Expense or project not found." }, { status: 404 });
  const [expense] = await db.update(projectExpenses).set({
    projectId: input.projectId, expenseDate: input.expenseDate, category: input.category,
    vendorName: input.vendorName || "Direct / No vendor", invoiceReference: input.invoiceReference || null,
    description: input.description, taxableAmount: taxable.toFixed(2), taxAmount: tax.toFixed(2),
    totalAmount: taxable.plus(tax).toFixed(2), status: input.status,
    approvedBy: input.status === "approved" ? (existing.approvedBy || session.userId) : null,
    approvedAt: input.status === "approved" ? (existing.approvedAt || new Date()) : null,
    updatedAt: new Date(),
  }).where(eq(projectExpenses.id, id)).returning();
  await AuditService.log({ actorId: session.userId, actorName: session.fullName, action: "PROJECT_EXPENSE_CORRECTED", entityType: "project_expenses", entityId: id, reason: input.reason, oldValues: existing, newValues: expense });
  return NextResponse.json({ expense });
}
