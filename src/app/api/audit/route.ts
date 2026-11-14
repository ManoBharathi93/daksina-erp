import { NextResponse } from 'next/server';
import { db } from '@/db';
import { auditLogs, retentionPolicies } from '@/db/schema';
import { desc } from 'drizzle-orm';
import { AuthService } from '@/services/auth';

export async function GET() {
  try {
    const session = await AuthService.getSession();
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized: Session required.' }, { status: 401 });
    }

    if (!AuthService.hasPermission(session.role, 'view_audit_logs')) {
      return NextResponse.json({ error: 'Forbidden: Insufficient privileges.' }, { status: 403 });
    }

    const logs = await db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(100);
    const policies = await db.select().from(retentionPolicies).orderBy(retentionPolicies.recordType);

    return NextResponse.json({ logs, policies });
  } catch (error: any) {
    console.error('[Audit API Error]', error);
    return NextResponse.json({ error: 'Failed to retrieve audit records.' }, { status: 500 });
  }
}
