import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { dailyProgressReports, projects } from "@/db/schema";
import { AuthService } from "@/services/auth";
import { AuditService } from "@/services/audit";
import { reportInput } from "@/services/daily-report-validation";
import { canWriteDailyReport } from "@/services/daily-report-access";

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await AuthService.getSession();
  if (!session)
    return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const { id } = await params;
  if (!z.uuid().safeParse(id).success)
    return NextResponse.json({ error: "Invalid report." }, { status: 400 });
  const [row] = await db
    .select({ report: dailyProgressReports, project: projects })
    .from(dailyProgressReports)
    .innerJoin(projects, eq(dailyProgressReports.projectId, projects.id))
    .where(eq(dailyProgressReports.id, id))
    .limit(1);
  if (!row)
    return NextResponse.json({ error: "Report not found." }, { status: 404 });
  if (
    row.report.status !== "draft" ||
    (row.report.submittedBy !== session.userId && session.role !== "owner_admin") ||
    !canWriteDailyReport(session, row.project)
  )
    return NextResponse.json(
      { error: "Only the author or an administrator can edit an unsubmitted draft." },
      { status: 403 },
    );
  let input: z.infer<typeof reportInput>;
  try {
    input = reportInput.parse(await req.json());
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Invalid report." },
      { status: 400 },
    );
  }
  if (
    input.projectId !== row.report.projectId ||
    input.reportDate !== row.report.reportDate
  )
    return NextResponse.json(
      { error: "Project and date cannot be changed after creation." },
      { status: 400 },
    );
  const [report] = await db
    .update(dailyProgressReports)
    .set({
      status: input.status,
      workItems: JSON.stringify(input.workItems),
      manpower: JSON.stringify(input.manpower),
      equipment: JSON.stringify(input.equipment),
      materials: JSON.stringify(input.materials),
      dieselLitres: input.dieselLitres.toFixed(2),
      delays: input.delays,
      safetyNotes: input.safetyNotes,
      nextWork: input.nextWork,
      submittedAt: input.status === "submitted" ? new Date() : null,
      updatedAt: new Date(),
    })
    .where(eq(dailyProgressReports.id, id))
    .returning();
  await AuditService.log({
    actorId: session.userId,
    actorName: session.fullName,
    action:
      input.status === "submitted"
        ? "DAILY_REPORT_SUBMITTED"
        : "DAILY_REPORT_DRAFT_UPDATED",
    entityType: "daily_progress_reports",
    entityId: id,
    reason: `${row.project.projectCode} ${input.reportDate}`,
  });
  return NextResponse.json({ report });
}
