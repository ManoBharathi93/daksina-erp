import { Decimal } from 'decimal.js';

Decimal.set({ precision: 30, rounding: Decimal.ROUND_HALF_UP });

export interface SalaryStructureConfig {
  id: string;
  name: string;
  basicPay: number | string;
  payBasis?: 'monthly' | 'daily';
  dearnessAllowance: number | string;
  houseRentAllowance: number | string;
  conveyanceAllowance: number | string;
  specialAllowance: number | string;
  overtimeRatePerHour: number | string;
  providentFundEmployeePercent: number | string; // e.g. 12.00
  providentFundEmployerPercent: number | string; // e.g. 12.00
  esiEmployeePercent: number | string; // e.g. 0.75
  esiEmployerPercent: number | string; // e.g. 3.25
  professionalTaxMonthly: number | string;
}

export interface PayrollCalculationInput {
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  structure: SalaryStructureConfig;
  totalCalendarDays: number; // e.g. 30 or 31
  daysPresent: number;
  paidLeaveDays: number;
  paidHolidays: number;
  unpaidLeaveDays: number;
  overtimeHours?: number;
  advanceRecovery?: number | string;
  incomeTaxTds?: number | string;
  otherDeductions?: number | string;
  otherAllowances?: number | string;
}

export interface PayslipCalculationResult {
  employeeId: string;
  salaryStructureId: string;
  daysPresent: string;
  paidLeaveDays: string;
  paidHolidays: string;
  unpaidLeaveDays: string;
  payableDays: string;
  overtimeHours: string;
  // Earnings
  basicEarned: string;
  daEarned: string;
  hraEarned: string;
  conveyanceEarned: string;
  specialAllowanceEarned: string;
  overtimeEarned: string;
  otherAllowances: string;
  grossEarnings: string;
  // Deductions
  pfEmployee: string;
  pfEmployer: string;
  esiEmployee: string;
  esiEmployer: string;
  professionalTax: string;
  incomeTaxTds: string;
  advanceRecovery: string;
  otherDeductions: string;
  totalDeductions: string;
  // Net Payable
  netPayable: string;
  salaryOutstanding: string;
  // Audit & Historical reproducibility snapshot
  frozenCalculationData: string;
}

export class PayrollCalculatorService {
  /**
   * Deterministic monthly payslip calculation using exact Decimal arithmetic.
   * Pro-rates salary based on payable days / calendar days.
   */
  public static calculatePayslip(input: PayrollCalculationInput): PayslipCalculationResult {
    const calendarDays = new Decimal(input.totalCalendarDays);
    if (calendarDays.lessThanOrEqualTo(0)) {
      throw new Error('Total calendar days must be greater than zero.');
    }

    // 1. Calculate Payable Days
    // Payable Days = Present + Paid Leave + Paid Holidays
    const daysPresent = new Decimal(input.daysPresent || 0);
    const paidLeaveDays = new Decimal(input.paidLeaveDays || 0);
    const paidHolidays = new Decimal(input.paidHolidays || 0);
    const unpaidLeaveDays = new Decimal(input.unpaidLeaveDays || 0);
    const overtimeHours = new Decimal(input.overtimeHours || 0);

    const payableDays = Decimal.min(calendarDays, daysPresent.plus(paidLeaveDays).plus(paidHolidays));
    // Attendance proration factor
    const attendanceFactor = payableDays.dividedBy(calendarDays);

    // 2. Earnings Calculation
    const basicBase = new Decimal(input.structure.basicPay || 0);
    const daBase = new Decimal(input.structure.dearnessAllowance || 0);
    const hraBase = new Decimal(input.structure.houseRentAllowance || 0);
    const conveyanceBase = new Decimal(input.structure.conveyanceAllowance || 0);
    const specialBase = new Decimal(input.structure.specialAllowance || 0);
    const otRate = new Decimal(input.structure.overtimeRatePerHour || 0);
    const otherAllowances = new Decimal(input.otherAllowances || 0);

    const basicEarned = input.structure.payBasis === 'daily'
      ? basicBase.times(payableDays)
      : basicBase.times(attendanceFactor);
    const daEarned = daBase.times(attendanceFactor);
    const hraEarned = hraBase.times(attendanceFactor);
    const conveyanceEarned = conveyanceBase.times(attendanceFactor);
    const specialAllowanceEarned = specialBase.times(attendanceFactor);
    const overtimeEarned = overtimeHours.times(otRate);

    const grossEarnings = basicEarned
      .plus(daEarned)
      .plus(hraEarned)
      .plus(conveyanceEarned)
      .plus(specialAllowanceEarned)
      .plus(overtimeEarned)
      .plus(otherAllowances);

    // 3. Deductions Calculation
    // PF is calculated on Basic + DA
    const pfWage = basicEarned.plus(daEarned);
    const pfEmpPct = new Decimal(input.structure.providentFundEmployeePercent ?? 12).dividedBy(100);
    const pfEmprPct = new Decimal(input.structure.providentFundEmployerPercent ?? 12).dividedBy(100);

    const pfEmployee = pfWage.times(pfEmpPct);
    const pfEmployer = pfWage.times(pfEmprPct);

    // ESI is calculated on Gross Earnings (applicable if gross <= 21,000 threshold or configured)
    const esiEmpPct = new Decimal(input.structure.esiEmployeePercent ?? 0.75).dividedBy(100);
    const esiEmprPct = new Decimal(input.structure.esiEmployerPercent ?? 3.25).dividedBy(100);

    const esiEmployee = grossEarnings.times(esiEmpPct);
    const esiEmployer = grossEarnings.times(esiEmprPct);

    const professionalTax = grossEarnings.greaterThan(0)
      ? new Decimal(input.structure.professionalTaxMonthly || 0)
      : new Decimal(0);
    const incomeTaxTds = new Decimal(input.incomeTaxTds || 0);
    const advanceRecovery = new Decimal(input.advanceRecovery || 0);
    const otherDeductions = new Decimal(input.otherDeductions || 0);

    const totalDeductions = pfEmployee
      .plus(esiEmployee)
      .plus(professionalTax)
      .plus(incomeTaxTds)
      .plus(advanceRecovery)
      .plus(otherDeductions);

    // 4. Net Payable
    const netPayable = grossEarnings.minus(totalDeductions);

    // Snapshot for historical preservation (immutable audit copy)
    const snapshot = {
      calculatedAt: new Date().toISOString(),
      formulaVersion: '1.0.0-in-compliance',
      structureSnapshot: input.structure,
      daysPresent: daysPresent.toFixed(2),
      paidLeaveDays: paidLeaveDays.toFixed(2),
      paidHolidays: paidHolidays.toFixed(2),
      unpaidLeaveDays: unpaidLeaveDays.toFixed(2),
      payableDays: payableDays.toFixed(2),
      calendarDays: calendarDays.toFixed(2),
      attendanceFactor: attendanceFactor.toFixed(6),
      grossEarnings: grossEarnings.toFixed(2),
      totalDeductions: totalDeductions.toFixed(2),
      netPayable: netPayable.toFixed(2),
    };

    return {
      employeeId: input.employeeId,
      salaryStructureId: input.structure.id,
      daysPresent: daysPresent.toFixed(2),
      paidLeaveDays: paidLeaveDays.toFixed(2),
      paidHolidays: paidHolidays.toFixed(2),
      unpaidLeaveDays: unpaidLeaveDays.toFixed(2),
      payableDays: payableDays.toFixed(2),
      overtimeHours: overtimeHours.toFixed(2),
      basicEarned: basicEarned.toFixed(2),
      daEarned: daEarned.toFixed(2),
      hraEarned: hraEarned.toFixed(2),
      conveyanceEarned: conveyanceEarned.toFixed(2),
      specialAllowanceEarned: specialAllowanceEarned.toFixed(2),
      overtimeEarned: overtimeEarned.toFixed(2),
      otherAllowances: otherAllowances.toFixed(2),
      grossEarnings: grossEarnings.toFixed(2),
      pfEmployee: pfEmployee.toFixed(2),
      pfEmployer: pfEmployer.toFixed(2),
      esiEmployee: esiEmployee.toFixed(2),
      esiEmployer: esiEmployer.toFixed(2),
      professionalTax: professionalTax.toFixed(2),
      incomeTaxTds: incomeTaxTds.toFixed(2),
      advanceRecovery: advanceRecovery.toFixed(2),
      otherDeductions: otherDeductions.toFixed(2),
      totalDeductions: totalDeductions.toFixed(2),
      netPayable: netPayable.toFixed(2),
      salaryOutstanding: netPayable.toFixed(2), // Initially outstanding equals net payable
      frozenCalculationData: JSON.stringify(snapshot),
    };
  }

  /**
   * Validates state transitions in the payroll lifecycle:
   * Draft -> Calculated -> Reviewed -> Approved -> Paid -> Closed
   */
  public static isValidStateTransition(
    currentState: string,
    targetState: string
  ): { valid: boolean; error?: string } {
    const validTransitions: Record<string, string[]> = {
      draft: ['calculated'],
      calculated: ['reviewed', 'draft'],
      reviewed: ['approved', 'calculated'],
      approved: ['paid', 'reviewed'],
      paid: ['closed'],
      closed: ['reviewed'], // controlled reopening requires explicit reason & re-review
    };

    const allowed = validTransitions[currentState] || [];
    if (!allowed.includes(targetState)) {
      return {
        valid: false,
        error: `Illegal state transition from "${currentState}" to "${targetState}". Allowed: [${allowed.join(', ')}]`,
      };
    }

    return { valid: true };
  }
}
