import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '@/db';
import { auditLogs, homepageTheme } from '@/db/schema';
import { AuthService } from '@/services/auth';
import { defaultHomeTheme, parseHomeTheme } from '@/services/home-theme';

export async function GET() {
  const session = await AuthService.getSession();
  if (!session || session.role !== 'owner_admin') return NextResponse.json({ error: 'Administrator access required.' }, { status: session ? 403 : 401 });
  const [saved] = await db.select().from(homepageTheme).where(eq(homepageTheme.id, 1)).limit(1);
  return NextResponse.json({ theme: saved ? { background: saved.background, accent: saved.accent, mode: saved.mode } : defaultHomeTheme }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function PUT(request: Request) {
  const session = await AuthService.getSession();
  if (!session || session.role !== 'owner_admin') return NextResponse.json({ error: 'Administrator access required.' }, { status: session ? 403 : 401 });
  if (session.mustChangePassword) return NextResponse.json({ error: 'Change your password first.' }, { status: 403 });
  let input: unknown;
  try { input = await request.json(); } catch { return NextResponse.json({ error: 'Invalid JSON.' }, { status: 400 }); }
  const theme = parseHomeTheme(input);
  if (!theme) return NextResponse.json({ error: 'Choose valid six-digit background and accent colors, plus light or dark mode.' }, { status: 400 });
  await db.transaction(async (tx) => {
    const [old] = await tx.select().from(homepageTheme).where(eq(homepageTheme.id, 1)).limit(1);
    await tx.insert(homepageTheme).values({ id: 1, ...theme, updatedBy: session.userId, updatedAt: new Date() })
      .onConflictDoUpdate({ target: homepageTheme.id, set: { ...theme, updatedBy: session.userId, updatedAt: new Date() } });
    await tx.insert(auditLogs).values({ actorId: session.userId, actorName: session.fullName, action: 'HOMEPAGE_THEME_UPDATE', entityType: 'homepage_theme', entityId: '1', oldValues: JSON.stringify(old ? { background: old.background, accent: old.accent, mode: old.mode } : defaultHomeTheme), newValues: JSON.stringify(theme), reason: 'Administrator published homepage appearance' });
  });
  return NextResponse.json({ theme }, { headers: { 'Cache-Control': 'no-store' } });
}
