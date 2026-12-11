import crypto from "crypto";
import sharp from "sharp";
import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { dailyProgressReports, projects } from "@/db/schema";
import { AuthService } from "@/services/auth";
import { canAccess } from "@/services/role-access";
import { getStorageProvider } from "@/services/storage";
import { canEditDailyReport, canViewDailyReport } from "@/services/daily-report-access";
import { AuditService } from "@/services/audit";

const stageSchema = z.enum(["before", "during", "completed"]);
type Photo = { stage: z.infer<typeof stageSchema>; key: string };

async function findReport(id: string) {
  if (!z.uuid().safeParse(id).success) return null;
  const [row] = await db
    .select({ report: dailyProgressReports, project: projects })
    .from(dailyProgressReports)
    .innerJoin(projects, eq(dailyProgressReports.projectId, projects.id))
    .where(eq(dailyProgressReports.id, id))
    .limit(1);
  return row || null;
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await AuthService.getSession();
  if (!session)
    return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  if (!await canAccess(session, 'daily_reports', 'update'))
    return NextResponse.json({ error: 'Daily report update access required.' }, { status: 403 });
  const { id } = await params;
  const row = await findReport(id);
  if (!row)
    return NextResponse.json({ error: "Report not found." }, { status: 404 });
  if (
    !canEditDailyReport(session, row.project, row.report.submittedBy)
  )
    return NextResponse.json(
      { error: "You cannot update this project's report photos." },
      { status: 403 },
    );
  const form = await req.formData();
  const reason = String(form.get("reason") || "").trim();
  if (row.report.status === "submitted" && (reason.length < 5 || reason.length > 500))
    return NextResponse.json({ error: "A photo correction reason (5–500 characters) is required." }, { status: 400 });
  const stage = stageSchema.safeParse(form.get("stage"));
  const file = form.get("photo");
  if (
    !stage.success ||
    !(file instanceof File) ||
    file.size > 5_000_000 ||
    file.size < 100 ||
    !["image/jpeg", "image/png", "image/webp"].includes(file.type)
  )
    return NextResponse.json(
      { error: "Choose a JPEG, PNG or WebP photo under 5 MB." },
      { status: 400 },
    );
  let buffer: Buffer;
  try {
    buffer = await sharp(Buffer.from(await file.arrayBuffer()))
      .rotate()
      .resize({
        width: 1600,
        height: 1600,
        fit: "inside",
        withoutEnlargement: true,
      })
      .jpeg({ quality: 80 })
      .toBuffer();
  } catch {
    return NextResponse.json(
      { error: "Could not read this image." },
      { status: 400 },
    );
  }
  const storage = getStorageProvider();
  const key = `daily-reports/${id}/${stage.data}-${crypto.randomBytes(12).toString("hex")}.jpg`;
  await storage.saveFile(key, buffer, "image/jpeg");
  const photos = (JSON.parse(row.report.photos) as Photo[]).filter(
    (p) => p.stage !== stage.data,
  );
  const previous = (JSON.parse(row.report.photos) as Photo[]).find(
    (p) => p.stage === stage.data,
  );
  photos.push({ stage: stage.data, key });
  try {
    await db
      .update(dailyProgressReports)
      .set({ photos: JSON.stringify(photos), updatedAt: new Date() })
      .where(eq(dailyProgressReports.id, id));
  } catch {
    await storage.deleteFile(key);
    throw new Error("Could not attach photo.");
  }
  if (previous) await storage.deleteFile(previous.key).catch(() => undefined);
  if (row.report.status === "submitted") await AuditService.log({ actorId: session.userId, actorName: session.fullName, action: "DAILY_REPORT_PHOTO_CORRECTED", entityType: "daily_progress_reports", entityId: id, reason, oldValues: { stage: stage.data, hadPhoto: !!previous }, newValues: { stage: stage.data, hasPhoto: true } });
  return NextResponse.json({ photos: photos.map((p) => ({ stage: p.stage })) });
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await AuthService.getSession();
  if (!session)
    return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  if (!await canAccess(session, 'daily_reports', 'read'))
    return NextResponse.json({ error: 'Daily report read access required.' }, { status: 403 });
  const { id } = await params;
  const row = await findReport(id);
  if (!row)
    return NextResponse.json({ error: "Report not found." }, { status: 404 });
  if (!canViewDailyReport(session, row.project, row.report.submittedBy, row.report.status))
    return NextResponse.json({ error: "Access denied." }, { status: 403 });
  const stage = stageSchema.safeParse(req.nextUrl.searchParams.get("stage"));
  const photo = stage.success
    ? (JSON.parse(row.report.photos) as Photo[]).find(
        (p) => p.stage === stage.data,
      )
    : null;
  if (!photo)
    return NextResponse.json({ error: "Photo not found." }, { status: 404 });
  const { buffer } = await getStorageProvider().readFile(photo.key);
  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "image/jpeg",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
