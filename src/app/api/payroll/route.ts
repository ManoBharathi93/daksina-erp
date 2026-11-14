import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db';
import { payrollPeriods } from '@/db/schema';
import { desc, eq, and } from 'drizzle-orm';
import { AuthService } from '@/services/auth';
import { AuditService } from '@/services/audit';
import { RetentionService } from '@/services/retention';

export async function GET() {
  try {
    const session = await AuthService.getSession();
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized: Session required.' }, { status: 401 });
    }

    if (!AuthService.hasPermission(session.role, 'view_payroll')) {
      return NextResponse.json({ error: 'Forbidden: Access to payroll is restricted.' }, { status: 403 });
    }

    const periods = await db.select().from(payrollPeriods).orderBy(desc(payrollPeriods.startDate));

    return NextResponse.json({ periods });
  } catch (error: any) {
    console.error('[Payroll GET Error]', error);
    return NextResponse.json({ error: 'Failed to retrieve payroll periods.' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await AuthService.getSession();
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized: Session required.' }, { status: 401 });
    }

    if (!AuthService.hasPermission(session.role, 'calculate_payroll')) {
      return NextResponse.json({ error: 'Forbidden: Insufficient privileges to create payroll runs.' }, { status: 403 });
    }

    const body = await req.json();
    const { month, year } = body;

    const periodMonth = parseInt(month, 10);
    const periodYear = parseInt(year, 10);

    if (isNaN(periodMonth) || periodMonth < 1 || periodMonth > 12 || isNaN(periodYear) || periodYear < 2020) {
      return NextResponse.json({ error: 'Valid month (1-12) and year (e.g. 2026) are required.' }, { status: 400 });
    }

    // Check if period already exists
    const [existing] = await db
      .select()
      .from(payrollPeriods)
      .where(and(eq(payrollPeriods.periodMonth, periodMonth), eq(payrollPeriods.periodYear, periodYear)))
      .limit(1);

    if (existing) {
      return NextResponse.json(
        { error: `Payroll period for ${periodMonth}/${periodYear} already exists.` },
        { status: 409 }
      );
    }

    // Compute calendar dates for the month
    const startDate = new Date(Date.UTC(periodYear, periodMonth - 1, 1));
    const endDate = new Date(Date.UTC(periodYear, periodMonth, 0)); // last day of month
    const totalCalendarDays = endDate.getUTCDate();
    const workingDays = totalCalendarDays - 4; // approximately 26 working days excluding Sundays

    const retentionDate = RetentionService.calculateRetentionDate(8); // 8-year statutory payroll retention

    const [newPeriod] = await db
      .insert(payrollPeriods)
      .values({
        periodMonth,
        periodYear,
        startDate: startDate.toISOString().split('T')[0],
        endDate: endDate.toISOString().split('T')[0],
        totalCalendarDays,
        workingDays,
        status: 'draft',
        retentionUntil: retentionDate,
      })
      .returning();

    await AuditService.log({
      actorId: session.userId,
      actorName: session.fullName,
      action: 'PAYROLL_PERIOD_CREATED',
      entityType: 'payroll_periods',
      entityId: newPeriod.id,
      reason: `Created draft payroll run for ${periodMonth}/${periodYear}`,
    });

    return NextResponse.json({
      success: true,
      message: `Draft payroll period for ${periodMonth}/${periodYear} created.`,
      period: newPeriod,
    });
  } catch (error: any) {
    console.error('[Payroll Period Create Error]', error);
    return NextResponse.json({ error: error.message || 'Failed to create payroll period.' }, { status: 500 });
  }
}
