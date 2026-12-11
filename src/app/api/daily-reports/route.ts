import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq, gte, lte } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { dailyProgressReports, projects, users } from "@/db/schema";
import { AuthService } from "@/services/auth";
import { canAccess, roleAccess } from "@/services/role-access";
import { AuditService } from "@/services/audit";
import { istToday } from "@/services/dashboard-period";
import { canEditDailyReport, canViewDailyReport, canWriteDailyReport } from "@/services/daily-report-access";
import {
  reportDateSchema,
  reportInput,
} from "@/services/daily-report-validation";

export async function GET(req: NextRequest) {
  const session = await AuthService.getSession();
  if (!session)
    return NextResponse.json(
      { error: "Sign in to view reports." },
      { status: 401 },
    );
  if (!await canAccess(session, 'daily_reports', 'read'))
    return NextResponse.json({ error: "Access denied." }, { status: 403 });
  const from = req.nextUrl.searchParams.get("from");
  const to = req.nextUrl.searchParams.get("to");
  if (
    (from && !reportDateSchema.safeParse(from).success) ||
    (to && !reportDateSchema.safeParse(to).success) ||
    (from && to && from > to)
  )
    return NextResponse.json({ error: "Invalid date range." }, { status: 400 });
  const where = [
    ...(from ? [gte(dailyProgressReports.reportDate, from)] : []),
    ...(to ? [lte(dailyProgressReports.reportDate, to)] : []),
  ];
  const rows = await db
    .select({
      report: dailyProgressReports,
      project: projects,
      author: users.fullName,
    })
    .from(dailyProgressReports)
    .innerJoin(projects, eq(dailyProgressReports.projectId, projects.id))
    .innerJoin(users, eq(dailyProgressReports.submittedBy, users.id))
    .where(where.length ? and(...where) : undefined)
    .orderBy(
      desc(dailyProgressReports.reportDate),
      desc(dailyProgressReports.createdAt),
    )
    .limit(500);
  const visible = rows.filter(
    ({ report, project }) => canViewDailyReport(session, project, report.submittedBy, report.status),
  );
  const availableProjects = await db.select().from(projects);
  const canCreate = await canAccess(session, 'daily_reports', 'create');
  return NextResponse.json({
    role: session.role,
    access: await roleAccess(session.role, 'daily_reports'),
    totalProjectCount: availableProjects.length,
    availableProjects: availableProjects
      .filter((project) => canCreate && canWriteDailyReport(session, project))
      .map((project) => ({
        id: project.id,
        name: project.name,
        code: project.projectCode,
        site: project.siteLocation,
      })),
    reports: visible.map(({ report, project, author }) => ({
      ...report,
      workItems: JSON.parse(report.workItems),
      manpower: JSON.parse(report.manpower),
      equipment: JSON.parse(report.equipment),
      materials: JSON.parse(report.materials),
      photos: JSON.parse(report.photos),
      projectName: project.name,
      projectCode: project.projectCode,
      siteLocation: project.siteLocation,
      author,
      canEdit: canEditDailyReport(session, project, report.submittedBy),
    })),
  });
}

export async function POST(req: NextRequest) {
  const session = await AuthService.getSession();
  if (!session)
    return NextResponse.json(
      { error: "Sign in to file a report." },
      { status: 401 },
    );
  if (!await canAccess(session, 'daily_reports', 'create'))
    return NextResponse.json({ error: "Access denied." }, { status: 403 });
  let input: z.infer<typeof reportInput>;
  try {
    input = reportInput.parse(await req.json());
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Invalid report." },
      { status: 400 },
    );
  }
  if (input.reportDate > istToday())
    return NextResponse.json(
      { error: "Reports cannot be dated in the future." },
      { status: 400 },
    );
  const [project] = await db
    .select()
    .from(projects)
    .where(eq(projects.id, input.projectId))
    .limit(1);
  if (!project)
    return NextResponse.json({ error: "Project not found." }, { status: 404 });
  if (!canWriteDailyReport(session, project))
    return NextResponse.json(
      { error: "You can file reports only for your assigned project or site." },
      { status: 403 },
    );
  const existing = await db
    .select({ id: dailyProgressReports.id })
    .from(dailyProgressReports)
    .where(
      and(
        eq(dailyProgressReports.projectId, input.projectId),
        eq(dailyProgressReports.reportDate, input.reportDate),
      ),
    )
    .limit(1);
  if (existing.length)
    return NextResponse.json(
      {
        error:
          "A report already exists for this project and date. Ask its author or an administrator to finish the draft.",
      },
      { status: 409 },
    );
  const [report] = await db
    .insert(dailyProgressReports)
    .values({
      projectId: input.projectId,
      reportDate: input.reportDate,
      status: input.status,
      workItems: JSON.stringify(input.workItems),
      manpower: JSON.stringify(input.manpower),
      equipment: JSON.stringify(input.equipment),
      materials: JSON.stringify(input.materials),
      dieselLitres: input.dieselLitres.toFixed(2),
      delays: input.delays,
      safetyNotes: input.safetyNotes,
      nextWork: input.nextWork,
      submittedBy: session.userId,
      submittedAt: input.status === "submitted" ? new Date() : null,
    })
    .returning();
  await AuditService.log({
    actorId: session.userId,
    actorName: session.fullName,
    action:
      input.status === "submitted"
        ? "DAILY_REPORT_SUBMITTED"
        : "DAILY_REPORT_DRAFTED",
    entityType: "daily_progress_reports",
    entityId: report.id,
    reason: `${project.projectCode} ${input.reportDate}`,
  });
  return NextResponse.json({ report }, { status: 201 });
}
