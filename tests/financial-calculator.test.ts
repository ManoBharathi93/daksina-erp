import { describe, it, expect } from 'vitest';
import {
  FinancialCalculatorService,
  ProjectFinancialInput,
} from '../src/services/financial-calculator';

describe('FinancialCalculatorService', () => {
  it('calculates metrics correctly for a standard healthy project', () => {
    const input: ProjectFinancialInput = {
      projectId: 'proj-1',
      projectCode: 'PRJ-2026-001',
      projectName: 'Girder Fabrication Plant A',
      approvedBudget: '500000.00',
      contractValue: '750000.00',
      estimatedRemainingCost: '100000.00',
      isLabourCostAllocated: true,
      expenses: [
        { id: 'e1', totalAmount: '150000.00', status: 'approved', category: 'steel' },
        { id: 'e2', totalAmount: '50000.00', status: 'approved', category: 'welding' },
        { id: 'e3', totalAmount: '20000.00', status: 'pending_approval', category: 'freight' }, // Unapproved must be excluded
      ],
      commitments: [
        { id: 'c1', committedAmount: '60000.00', status: 'active' },
        { id: 'c2', committedAmount: '40000.00', status: 'converted_to_incurred' }, // Converted must be excluded from K
      ],
      labourAllocations: [
        { id: 'l1', totalLabourCost: '80000.00' },
      ],
      invoices: [
        { id: 'i1', grossAmount: '400000.00', taxableValue: '338983.05', status: 'partially_paid', dueDate: '2026-10-30' },
        { id: 'i2', grossAmount: '100000.00', taxableValue: '84745.76', status: 'draft', dueDate: '2026-11-15' }, // Draft must be excluded
      ],
      receiptsAllocated: [
        { allocatedAmount: '250000.00' },
      ],
    };

    const res = FinancialCalculatorService.calculateProjectFinancials(input);

    // C = 150000 + 50000 + 80000 = 280000.00
    expect(res.actualIncurredCost).toBe('280000.00');
    // K = 60000.00 (c2 converted is not in K)
    expect(res.approvedCommitments).toBe('60000.00');
    // Budget remaining = 500000 - 280000 = 220000.00
    expect(res.budgetRemaining).toBe('220000.00');
    // Budget remaining after commitments = 500000 - 280000 - 60000 = 160000.00
    expect(res.budgetRemainingAfterCommitments).toBe('160000.00');
    // Budget utilisation = (280000 / 500000) * 100 = 56.00%
    expect(res.budgetUtilisationPercent).toBe('56.00');
    // Invoiced revenue = only i1 = 400000.00
    expect(res.invoicedRevenue).toBe('400000.00');
    // Cash collected = 250000.00
    expect(res.cashCollected).toBe('250000.00');
    // Outstanding receivables = 400000 - 250000 = 150000.00
    expect(res.outstandingReceivables).toBe('150000.00');
    // Actual profit = 400000 - 280000 = 120000.00
    expect(res.actualProfit).toBe('120000.00');
    // Actual profit margin = (120000 / 400000) * 100 = 30.00%
    expect(res.actualProfitMarginPercent).toBe('30.00');
    // Forecast final cost = 280000 + 100000 = 380000.00
    expect(res.forecastFinalCost).toBe('380000.00');
    // Forecast profit = 750000 - 380000 = 370000.00
    expect(res.forecastProfit).toBe('370000.00');
    // Forecast profit margin = (370000 / 750000) * 100 = 49.33%
    expect(res.forecastProfitMarginPercent).toBe('49.33');
    expect(res.isOverBudget).toBe(false);
    expect(res.isProfitCalculationComplete).toBe(true);
    expect(res.unapprovedExpenseCount).toBe(1);
  });

  it('handles zero budget gracefully without division by zero', () => {
    const input: ProjectFinancialInput = {
      projectId: 'proj-zero',
      projectCode: 'PRJ-ZERO',
      projectName: 'Internal Prototype',
      approvedBudget: '0.00',
      contractValue: '0.00',
      isLabourCostAllocated: true,
      expenses: [{ id: 'e1', totalAmount: '15000.00', status: 'approved', category: 'steel' }],
      commitments: [],
      labourAllocations: [],
      invoices: [],
      receiptsAllocated: [],
    };

    const res = FinancialCalculatorService.calculateProjectFinancials(input);
    expect(res.budgetUtilisationPercent).toBe('0.00');
    expect(res.budgetRemaining).toBe('-15000.00');
    expect(res.actualProfitMarginPercent).toBe('0.00');
    expect(res.forecastProfitMarginPercent).toBe('0.00');
    expect(res.isOverBudget).toBe(false); // Zero budget is not flagged over budget
  });

  it('detects over-budget variance correctly', () => {
    const input: ProjectFinancialInput = {
      projectId: 'proj-over',
      projectCode: 'PRJ-OVER',
      projectName: 'Complex Bridge Truss',
      approvedBudget: '100000.00',
      contractValue: '150000.00',
      isLabourCostAllocated: true,
      expenses: [
        { id: 'e1', totalAmount: '120000.00', status: 'approved', category: 'subcontractor' },
      ],
      commitments: [],
      labourAllocations: [],
      invoices: [],
      receiptsAllocated: [],
    };

    const res = FinancialCalculatorService.calculateProjectFinancials(input);
    expect(res.budgetRemaining).toBe('-20000.00');
    expect(res.budgetUtilisationPercent).toBe('120.00');
    expect(res.isOverBudget).toBe(true);
  });

  it('honestly flags incomplete profit when labour cost is unallocated', () => {
    const input: ProjectFinancialInput = {
      projectId: 'proj-unallocated',
      projectCode: 'PRJ-UNALLOC',
      projectName: 'Unallocated Tank Fab',
      approvedBudget: '200000.00',
      contractValue: '300000.00',
      isLabourCostAllocated: false, // Labour unallocated!
      expenses: [{ id: 'e1', totalAmount: '50000.00', status: 'approved', category: 'steel' }],
      commitments: [],
      labourAllocations: [],
      invoices: [{ id: 'i1', grossAmount: '100000.00', taxableValue: '84745.76', status: 'sent', dueDate: '2026-11-01' }],
      receiptsAllocated: [],
    };

    const res = FinancialCalculatorService.calculateProjectFinancials(input);
    expect(res.hasUnallocatedLabour).toBe(true);
    expect(res.isProfitCalculationComplete).toBe(false);
  });

  it('excludes cancelled invoices from revenue and profit calculations', () => {
    const input: ProjectFinancialInput = {
      projectId: 'proj-cancelled-inv',
      projectCode: 'PRJ-CANC',
      projectName: 'Cancelled Order Work',
      approvedBudget: '100000.00',
      contractValue: '150000.00',
      isLabourCostAllocated: true,
      expenses: [],
      commitments: [],
      labourAllocations: [],
      invoices: [
        { id: 'i1', grossAmount: '50000.00', taxableValue: '42372.88', status: 'cancelled', dueDate: '2026-10-01' },
      ],
      receiptsAllocated: [],
    };

    const res = FinancialCalculatorService.calculateProjectFinancials(input);
    expect(res.invoicedRevenue).toBe('0.00');
    expect(res.actualProfit).toBe('0.00');
  });

  it('aggregates executive dashboard metrics across multiple projects accurately', () => {
    const p1 = FinancialCalculatorService.calculateProjectFinancials({
      projectId: 'p1',
      projectCode: 'P1',
      projectName: 'P1',
      approvedBudget: '100000.00',
      contractValue: '150000.00',
      estimatedRemainingCost: '20000.00',
      isLabourCostAllocated: true,
      expenses: [{ id: 'e1', totalAmount: '40000.00', status: 'approved', category: 'steel' }],
      commitments: [{ id: 'c1', committedAmount: '10000.00', status: 'active' }],
      labourAllocations: [{ id: 'l1', totalLabourCost: '10000.00' }],
      invoices: [{ id: 'i1', grossAmount: '80000.00', taxableValue: '67796.61', status: 'sent', dueDate: '2026-11-01' }],
      receiptsAllocated: [{ allocatedAmount: '50000.00' }],
    });

    const p2 = FinancialCalculatorService.calculateProjectFinancials({
      projectId: 'p2',
      projectCode: 'P2',
      projectName: 'P2',
      approvedBudget: '200000.00',
      contractValue: '250000.00',
      estimatedRemainingCost: '50000.00',
      isLabourCostAllocated: false, // Incomplete labour!
      expenses: [{ id: 'e2', totalAmount: '220000.00', status: 'approved', category: 'subcontractor' }], // Over budget!
      commitments: [],
      labourAllocations: [],
      invoices: [{ id: 'i2', grossAmount: '200000.00', taxableValue: '169491.53', status: 'sent', dueDate: '2026-11-01' }],
      receiptsAllocated: [{ allocatedAmount: '200000.00' }],
    });

    const summary = FinancialCalculatorService.calculateExecutiveDashboard([p1, p2]);

    // Total Budget = 100000 + 200000 = 300000.00
    expect(summary.totalApprovedBudget).toBe('300000.00');
    // Total Incurred = (40000 + 10000) + 220000 = 270000.00
    expect(summary.totalActualIncurredCost).toBe('270000.00');
    // Budget remaining = 300000 - 270000 = 30000.00
    expect(summary.totalBudgetRemaining).toBe('30000.00');
    // Total invoiced = 80000 + 200000 = 280000.00
    expect(summary.totalInvoicedRevenue).toBe('280000.00');
    // Total collected = 50000 + 200000 = 250000.00
    expect(summary.totalCashCollected).toBe('250000.00');
    // Outstanding = 280000 - 250000 = 30000.00
    expect(summary.totalOutstandingReceivables).toBe('30000.00');
    // Over budget count = 1 (p2)
    expect(summary.projectsOverBudgetCount).toBe(1);
    // Incomplete count = 1 (p2)
    expect(summary.projectsWithIncompleteDataCount).toBe(1);
  });
});
