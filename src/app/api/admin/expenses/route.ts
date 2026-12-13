import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq, gte, lte, inArray } from "drizzle-orm";
import { db } from "@/db";
import { projectExpenses, projects } from "@/db/schema";
import { AuthService } from "@/services/auth";
import { validRange } from "@/services/dashboard-period";
import { canAccess, roleAccess } from "@/services/role-access";
import { canAccessProject } from "@/services/daily-report-access";

export async function GET(req: NextRequest) {
  const session = await AuthService.getSession();
  if (!session) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  if (!(await canAccess(session, "daily_expenses", "read"))) return NextResponse.json({ error: "Access denied." }, { status: 403 });
  const from = req.nextUrl.searchParams.get("from") || "";
  const to = req.nextUrl.searchParams.get("to") || "";
  if (!validRange(from, to)) return NextResponse.json({ error: "Choose a valid period of up to one year." }, { status: 400 });
  const allProjectRows = await db.select({ id: projects.id, name: projects.name, code: projects.projectCode, site: projects.siteLocation, projectManagerId: projects.projectManagerId }).from(projects);
  const projectRows = allProjectRows.filter(p => canAccessProject(session, { projectManagerId: p.projectManagerId, siteLocation: p.site }));
  const allRows = projectRows.length ? await db.select({ expense: projectExpenses, projectName: projects.name, projectCode: projects.projectCode, site: projects.siteLocation })
      .from(projectExpenses).innerJoin(projects, eq(projectExpenses.projectId, projects.id))
      .where(and(inArray(projectExpenses.projectId, projectRows.map(p => p.id)), gte(projectExpenses.expenseDate, from), lte(projectExpenses.expenseDate, to)))
      .orderBy(desc(projectExpenses.expenseDate), desc(projectExpenses.createdAt)).limit(500) : [];
  return NextResponse.json({ projects: projectRows, expenses: allRows.map(({ expense, ...project }) => ({ ...expense, ...project })), limit: 500, access: await roleAccess(session.role, "daily_expenses"), canApprove: session.role === "owner_admin" });
}
