import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { dailyProgressReports, projects } from "@/db/schema";
import { AuthService } from "@/services/auth";
import { canAccess } from "@/services/role-access";
import { AuditService } from "@/services/audit";
import { reportInput } from "@/services/daily-report-validation";
import { canEditDailyReport } from "@/services/daily-report-access";

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await AuthService.getSession();
  if (!session)
    return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  if (!await canAccess(session, 'daily_reports', 'update'))
    return NextResponse.json({ error: 'Daily report update access required.' }, { status: 403 });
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
    !canEditDailyReport(session, row.project, row.report.submittedBy)
  )
    return NextResponse.json(
      { error: "You cannot update this project's report." },
      { status: 403 },
    );
  let input: z.infer<typeof reportInput>;
  let reason = "";
  try {
    const body = await req.json();
    reason = typeof body.reason === "string" ? body.reason.trim() : "";
    input = reportInput.parse(body);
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
  if (row.report.status === "submitted" && (input.status !== "submitted" || reason.length < 5 || reason.length > 500))
    return NextResponse.json({ error: "Keep this report submitted and give a correction reason (5–500 characters)." }, { status: 400 });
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
      submittedAt: input.status === "submitted" ? (row.report.submittedAt || new Date()) : null,
      updatedAt: new Date(),
    })
    .where(eq(dailyProgressReports.id, id))
    .returning();
  await AuditService.log({
    actorId: session.userId,
    actorName: session.fullName,
    action:
      row.report.status === "submitted" ? "DAILY_REPORT_CORRECTED" : input.status === "submitted"
        ? "DAILY_REPORT_SUBMITTED"
        : "DAILY_REPORT_DRAFT_UPDATED",
    entityType: "daily_progress_reports",
    entityId: id,
    reason: row.report.status === "submitted" ? reason : `${row.project.projectCode} ${input.reportDate}`,
    oldValues: row.report.status === "submitted" ? row.report : undefined,
    newValues: row.report.status === "submitted" ? report : undefined,
  });
  return NextResponse.json({ report });
}
