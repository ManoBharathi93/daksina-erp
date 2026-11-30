import { describe, it, expect } from 'vitest';
import {
  PayrollCalculatorService,
  PayrollCalculationInput,
  SalaryStructureConfig,
} from '../src/services/payroll-calculator';

describe('PayrollCalculatorService', () => {
  const sampleStructure: SalaryStructureConfig = {
    id: 'struct-1',
    name: 'Senior Fabricator',
    basicPay: '20000.00',
    dearnessAllowance: '5000.00',
    houseRentAllowance: '6000.00',
    conveyanceAllowance: '2000.00',
    specialAllowance: '2000.00',
    overtimeRatePerHour: '150.00',
    providentFundEmployeePercent: '12.00',
    providentFundEmployerPercent: '12.00',
    esiEmployeePercent: '0.75',
    esiEmployerPercent: '3.25',
    professionalTaxMonthly: '200.00',
  };

  it('calculates full-month payslip accurately without loss of pay', () => {
    const input: PayrollCalculationInput = {
      employeeId: 'emp-101',
      employeeCode: 'DTF-001',
      employeeName: 'Karthik Subramanian',
      structure: sampleStructure,
      totalCalendarDays: 30,
      daysPresent: 26,
      paidLeaveDays: 2,
      paidHolidays: 2,
      unpaidLeaveDays: 0,
      overtimeHours: 10, // 10 * 150 = 1500
      advanceRecovery: '1000.00',
    };

    const res = PayrollCalculatorService.calculatePayslip(input);

    // Payable days = 26 + 2 + 2 = 30
    expect(res.payableDays).toBe('30.00');
    // Basic = 20000, DA = 5000, HRA = 6000, Conv = 2000, Special = 2000, OT = 1500
    // Gross = 20000 + 5000 + 6000 + 2000 + 2000 + 1500 = 36500.00
    expect(res.basicEarned).toBe('20000.00');
    expect(res.daEarned).toBe('5000.00');
    expect(res.overtimeEarned).toBe('1500.00');
    expect(res.grossEarnings).toBe('36500.00');

    // PF Wage = Basic + DA = 25000. 12% = 3000.00
    expect(res.pfEmployee).toBe('3000.00');
    expect(res.pfEmployer).toBe('3000.00');

    // ESI on Gross 36500 * 0.75% = 273.75
    expect(res.esiEmployee).toBe('273.75');
    // PT = 200.00
    expect(res.professionalTax).toBe('200.00');
    // Advance = 1000.00
    expect(res.advanceRecovery).toBe('1000.00');

    // Total deductions = 3000 + 273.75 + 200 + 1000 = 4473.75
    expect(res.totalDeductions).toBe('4473.75');

    // Net payable = 36500 - 4473.75 = 32026.25
    expect(res.netPayable).toBe('32026.25');
    expect(res.salaryOutstanding).toBe('32026.25');

    // Snapshot is JSON containing full reproducibility parameters
    const snapshot = JSON.parse(res.frozenCalculationData);
    expect(snapshot.netPayable).toBe('32026.25');
    expect(snapshot.formulaVersion).toBe('1.0.0-in-compliance');
  });

  it('prorates earnings when employee has unpaid leave (Loss of Pay)', () => {
    const input: PayrollCalculationInput = {
      employeeId: 'emp-102',
      employeeCode: 'DTF-002',
      employeeName: 'Muthu Kumar',
      structure: sampleStructure,
      totalCalendarDays: 30,
      daysPresent: 18,
      paidLeaveDays: 2,
      paidHolidays: 0,
      unpaidLeaveDays: 10, // 20 payable days of 30 = 2/3
      overtimeHours: 0,
    };

    const res = PayrollCalculatorService.calculatePayslip(input);
    expect(res.payableDays).toBe('20.00');
    // Basic = 20000 * (20/30) = 13333.33
    expect(res.basicEarned).toBe('13333.33');
    // DA = 5000 * (20/30) = 3333.33
    expect(res.daEarned).toBe('3333.33');
  });

  it('pays a daily wage for payable days and respects zero statutory rates', () => {
    const result = PayrollCalculatorService.calculatePayslip({
      employeeId: 'emp-daily', employeeCode: 'DTF-099', employeeName: 'Daily Worker',
      structure: {
        ...sampleStructure, payBasis: 'daily', basicPay: '800.00',
        dearnessAllowance: '0', houseRentAllowance: '0', conveyanceAllowance: '0', specialAllowance: '0',
        providentFundEmployeePercent: '0', providentFundEmployerPercent: '0',
        esiEmployeePercent: '0', esiEmployerPercent: '0', professionalTaxMonthly: '0',
      },
      totalCalendarDays: 30, daysPresent: 12, paidLeaveDays: 0, paidHolidays: 0, unpaidLeaveDays: 0,
    });
    expect(result.basicEarned).toBe('9600.00');
    expect(result.pfEmployee).toBe('0.00');
    expect(result.esiEmployee).toBe('0.00');
    expect(result.netPayable).toBe('9600.00');
  });

  it('never invents pay or allows payable days above the calendar period', () => {
    const noAttendance = PayrollCalculatorService.calculatePayslip({
      employeeId: 'emp-103', employeeCode: 'DTF-003', employeeName: 'No Attendance',
      structure: sampleStructure, totalCalendarDays: 30, daysPresent: 0,
      paidLeaveDays: 0, paidHolidays: 0, unpaidLeaveDays: 30,
    });
    expect(noAttendance.grossEarnings).toBe('0.00');
    expect(noAttendance.professionalTax).toBe('0.00');
    expect(noAttendance.netPayable).toBe('0.00');

    const capped = PayrollCalculatorService.calculatePayslip({
      employeeId: 'emp-104', employeeCode: 'DTF-004', employeeName: 'Capped Days',
      structure: sampleStructure, totalCalendarDays: 30, daysPresent: 30,
      paidLeaveDays: 3, paidHolidays: 2, unpaidLeaveDays: 0,
    });
    expect(capped.payableDays).toBe('30.00');
  });

  it('enforces valid state machine transitions', () => {
    expect(PayrollCalculatorService.isValidStateTransition('draft', 'calculated').valid).toBe(true);
    expect(PayrollCalculatorService.isValidStateTransition('calculated', 'reviewed').valid).toBe(true);
    expect(PayrollCalculatorService.isValidStateTransition('reviewed', 'approved').valid).toBe(true);
    expect(PayrollCalculatorService.isValidStateTransition('approved', 'paid').valid).toBe(true);
    expect(PayrollCalculatorService.isValidStateTransition('paid', 'closed').valid).toBe(true);
    expect(PayrollCalculatorService.isValidStateTransition('closed', 'reviewed').valid).toBe(true);

    // Illegal transitions:
    expect(PayrollCalculatorService.isValidStateTransition('draft', 'approved').valid).toBe(false);
    expect(PayrollCalculatorService.isValidStateTransition('draft', 'paid').valid).toBe(false);
    expect(PayrollCalculatorService.isValidStateTransition('calculated', 'paid').valid).toBe(false);
  });
});
