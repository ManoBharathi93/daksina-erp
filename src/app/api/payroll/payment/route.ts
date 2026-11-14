import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db';
import { salaryPayments, payslips, payrollPeriods } from '@/db/schema';
import { eq, and, sql } from 'drizzle-orm';
import { AuthService } from '@/services/auth';
import { AuditService } from '@/services/audit';
import { Decimal } from 'decimal.js';

class PaymentValidationError extends Error {}

export async function POST(req: NextRequest) {
  try {
    const session = await AuthService.getSession();
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized: Session required.' }, { status: 401 });
    }

    if (!AuthService.hasPermission(session.role, 'pay_salary')) {
      return NextResponse.json({ error: 'Forbidden: Insufficient privileges to record salary payments.' }, { status: 403 });
    }

    const body = await req.json();
    const { payslipId, paymentDate, paymentMode, referenceNumber, amountPaid, notes } = body;

    if (!payslipId || !paymentDate || !paymentMode || !referenceNumber || !amountPaid) {
      return NextResponse.json(
        { error: 'Payslip ID, payment date, mode, reference UTR/cheque, and amount are required.' },
        { status: 400 }
      );
    }

    const payAmountDec = new Decimal(amountPaid);
    if (payAmountDec.lessThanOrEqualTo(0)) {
      return NextResponse.json({ error: 'Payment amount must be greater than zero.' }, { status: 400 });
    }

    const result = await db.transaction(async (tx) => {
      await tx.execute(sql`SELECT id FROM payslips WHERE id = ${payslipId} FOR UPDATE`);
      const [payslip] = await tx.select().from(payslips).where(eq(payslips.id, payslipId)).limit(1);
      if (!payslip) throw new PaymentValidationError('Payslip not found.');
      await tx.execute(sql`SELECT id FROM payroll_periods WHERE id = ${payslip.payrollPeriodId} FOR UPDATE`);
      const [payrollPeriod] = await tx.select().from(payrollPeriods).where(eq(payrollPeriods.id, payslip.payrollPeriodId)).limit(1);
      if (!payrollPeriod || payrollPeriod.status !== 'approved') {
        throw new PaymentValidationError('Salary can be disbursed only after the payroll period is approved.');
      }
      const [duplicate] = await tx.select({ id: salaryPayments.id }).from(salaryPayments).where(and(
        eq(salaryPayments.payslipId, payslipId), eq(salaryPayments.referenceNumber, referenceNumber)
      )).limit(1);
      if (duplicate) throw new PaymentValidationError('This payment reference has already been recorded for the payslip.');

      const currentOutstanding = new Decimal(payslip.salaryOutstanding || 0);
      if (payAmountDec.greaterThan(currentOutstanding)) {
        throw new PaymentValidationError(`Payment exceeds the outstanding salary of ₹${currentOutstanding.toFixed(2)}.`);
      }
      const [newPayment] = await tx.insert(salaryPayments).values({
        payslipId, paymentDate, paymentMode, referenceNumber,
        amountPaid: payAmountDec.toFixed(2), paidBy: session.userId, notes: notes || null,
      }).returning();
      const updatedPaid = new Decimal(payslip.amountPaid || 0).plus(payAmountDec);
      const outstanding = new Decimal(payslip.netPayable).minus(updatedPaid);
      await tx.update(payslips).set({
        amountPaid: updatedPaid.toFixed(2),
        salaryOutstanding: outstanding.toFixed(2),
        paymentStatus: outstanding.isZero() ? 'paid' : 'partially_paid',
        updatedAt: new Date(),
      }).where(eq(payslips.id, payslipId));

      const [totals] = await tx.select({ amount: sql<string>`coalesce(sum(${salaryPayments.amountPaid}), 0)` })
        .from(salaryPayments)
        .innerJoin(payslips, eq(salaryPayments.payslipId, payslips.id))
        .where(eq(payslips.payrollPeriodId, payrollPeriod.id));
      const periodPaidTotal = new Decimal(totals?.amount || 0);
      const periodOutstandingTotal = Decimal.max(0, new Decimal(payrollPeriod.netPayableTotal).minus(periodPaidTotal));
      await tx.update(payrollPeriods).set({
        paidTotal: periodPaidTotal.toFixed(2), outstandingTotal: periodOutstandingTotal.toFixed(2), updatedAt: new Date(),
      }).where(eq(payrollPeriods.id, payrollPeriod.id));
      return { newPayment, outstanding };
    });

    await AuditService.log({
      actorId: session.userId,
      actorName: session.fullName,
      action: 'SALARY_PAYMENT_RECORDED',
      entityType: 'salary_payments',
      entityId: result.newPayment.id,
      reason: `Recorded salary disbursement of ₹${payAmountDec.toFixed(2)} via ${paymentMode} (Ref: ${referenceNumber})`,
    });

    return NextResponse.json({
      success: true,
      message: `Payment of ₹${payAmountDec.toFixed(2)} recorded successfully. Outstanding: ₹${result.outstanding.toFixed(2)}`,
      payment: result.newPayment,
    });
  } catch (error: any) {
    if (error instanceof PaymentValidationError) {
      return NextResponse.json({ error: error.message }, { status: error.message === 'Payslip not found.' ? 404 : 400 });
    }
    console.error('[Salary Payment Error]', error);
    return NextResponse.json({ error: error.message || 'Failed to record salary payment.' }, { status: 500 });
  }
}
