import { Decimal } from 'decimal.js';

// Configure Decimal.js for strict financial precision (30 digits, ROUND_HALF_UP standard)
Decimal.set({ precision: 30, rounding: Decimal.ROUND_HALF_UP });

export interface ProjectFinancialInput {
  projectId: string;
  projectCode: string;
  projectName: string;
  approvedBudget: number | string; // B
  contractValue: number | string; // Expected Revenue
  estimatedRemainingCost?: number | string;
  isLabourCostAllocated: boolean;
  expenses: Array<{
    id: string;
    totalAmount: number | string;
    status: 'approved' | 'pending_approval' | 'rejected';
    category: string;
  }>;
  commitments: Array<{
    id: string;
    committedAmount: number | string;
    status: 'active' | 'converted_to_incurred' | 'cancelled';
  }>;
  labourAllocations: Array<{
    id: string;
    totalLabourCost: number | string;
  }>;
  invoices: Array<{
    id: string;
    grossAmount: number | string;
    taxableValue: number | string;
    status: 'draft' | 'sent' | 'partially_paid' | 'paid' | 'cancelled' | 'overdue';
    dueDate: string;
  }>;
  receiptsAllocated: Array<{
    allocatedAmount: number | string;
  }>;
}

export interface ProjectFinancialResult {
  projectId: string;
  projectCode: string;
  projectName: string;
  // Core metrics
  approvedBudget: string; // B
  actualIncurredCost: string; // C
  approvedCommitments: string; // K (unincurred only)
  budgetRemaining: string; // B - C
  budgetRemainingAfterCommitments: string; // B - C - K
  budgetUtilisationPercent: string; // (C / B) * 100
  // Revenue & Collections
  contractValue: string;
  invoicedRevenue: string;
  cashCollected: string;
  outstandingReceivables: string;
  // Profit & Margins
  actualProfit: string; // Invoiced - C
  actualProfitMarginPercent: string;
  forecastFinalCost: string; // C + estimatedRemaining
  forecastProfit: string; // Contract Value - Forecast Final Cost
  forecastProfitMarginPercent: string;
  // Health & Governance indicators
  isOverBudget: boolean;
  hasUnallocatedLabour: boolean;
  isProfitCalculationComplete: boolean;
  unapprovedExpenseCount: number;
  overdueInvoiceCount: number;
}

export interface ExecutiveDashboardSummary {
  totalApprovedBudget: string;
  totalActualIncurredCost: string;
  totalApprovedCommitments: string;
  totalBudgetRemaining: string;
  totalBudgetRemainingAfterCommitments: string;
  overallBudgetUtilisationPercent: string;
  totalContractValue: string;
  totalInvoicedRevenue: string;
  totalCashCollected: string;
  totalOutstandingReceivables: string;
  totalActualProfit: string;
  overallProfitMarginPercent: string;
  totalForecastFinalCost: string;
  totalForecastProfit: string;
  overallForecastMarginPercent: string;
  projectsOverBudgetCount: number;
  projectsWithIncompleteDataCount: number;
  totalUnapprovedExpenses: string;
  unapprovedExpenseCount: number;
  totalOverdueReceivables: string;
  overdueInvoiceCount: number;
}

export class FinancialCalculatorService {
  /**
   * Calculates reproducible, auditable financial metrics for a single project
   */
  public static calculateProjectFinancials(input: ProjectFinancialInput): ProjectFinancialResult {
    const B = new Decimal(input.approvedBudget || 0);
    const contractValue = new Decimal(input.contractValue || 0);
    const estimatedRemainingCost = new Decimal(input.estimatedRemainingCost || 0);

    // 1. Calculate Actual Incurred Cost (C):
    // Only approved project expenses + approved labour allocations
    let approvedExpenseTotal = new Decimal(0);
    let unapprovedCount = 0;

    for (const exp of input.expenses) {
      if (exp.status === 'approved') {
        approvedExpenseTotal = approvedExpenseTotal.plus(new Decimal(exp.totalAmount || 0));
      } else if (exp.status === 'pending_approval') {
        unapprovedCount++;
      }
    }

    let labourTotal = new Decimal(0);
    for (const lab of input.labourAllocations) {
      labourTotal = labourTotal.plus(new Decimal(lab.totalLabourCost || 0));
    }

    const C = approvedExpenseTotal.plus(labourTotal);

    // 2. Calculate Approved Commitments (K):
    // MUST exclude commitments already converted to incurred expenses (prevent double-counting)
    let K = new Decimal(0);
    for (const com of input.commitments) {
      if (com.status === 'active') {
        K = K.plus(new Decimal(com.committedAmount || 0));
      }
    }

    // 3. Budget Metrics
    const budgetRemaining = B.minus(C);
    const budgetRemainingAfterCommitments = B.minus(C).minus(K);
    const budgetUtilisationPercent = B.greaterThan(0)
      ? C.dividedBy(B).times(100)
      : new Decimal(0);

    // 4. Invoiced Revenue & Receivables
    // Only valid invoices (exclude draft and cancelled)
    let invoicedTotal = new Decimal(0);
    let overdueCount = 0;
    const now = new Date();

    for (const inv of input.invoices) {
      if (inv.status !== 'draft' && inv.status !== 'cancelled') {
        invoicedTotal = invoicedTotal.plus(new Decimal(inv.grossAmount || 0));
        if (inv.status === 'overdue' || (inv.dueDate && new Date(inv.dueDate) < now && inv.status !== 'paid')) {
          overdueCount++;
        }
      }
    }

    // 5. Cash Collected
    let cashCollected = new Decimal(0);
    for (const alloc of input.receiptsAllocated) {
      cashCollected = cashCollected.plus(new Decimal(alloc.allocatedAmount || 0));
    }

    const outstandingReceivables = invoicedTotal.minus(cashCollected);

    // 6. Actual Project Profit & Margin: R - C
    // If invoiced revenue is R:
    const actualProfit = invoicedTotal.minus(C);
    const actualProfitMarginPercent = invoicedTotal.greaterThan(0)
      ? actualProfit.dividedBy(invoicedTotal).times(100)
      : new Decimal(0);

    // 7. Forecast Final Cost & Profit
    const forecastFinalCost = C.plus(estimatedRemainingCost);
    const forecastProfit = contractValue.minus(forecastFinalCost);
    const forecastProfitMarginPercent = contractValue.greaterThan(0)
      ? forecastProfit.dividedBy(contractValue).times(100)
      : new Decimal(0);

    const isOverBudget = C.greaterThan(B) && B.greaterThan(0);
    const hasUnallocatedLabour = !input.isLabourCostAllocated;
    const isProfitCalculationComplete = input.isLabourCostAllocated;

    return {
      projectId: input.projectId,
      projectCode: input.projectCode,
      projectName: input.projectName,
      approvedBudget: B.toFixed(2),
      actualIncurredCost: C.toFixed(2),
      approvedCommitments: K.toFixed(2),
      budgetRemaining: budgetRemaining.toFixed(2),
      budgetRemainingAfterCommitments: budgetRemainingAfterCommitments.toFixed(2),
      budgetUtilisationPercent: budgetUtilisationPercent.toFixed(2),
      contractValue: contractValue.toFixed(2),
      invoicedRevenue: invoicedTotal.toFixed(2),
      cashCollected: cashCollected.toFixed(2),
      outstandingReceivables: outstandingReceivables.toFixed(2),
      actualProfit: actualProfit.toFixed(2),
      actualProfitMarginPercent: actualProfitMarginPercent.toFixed(2),
      forecastFinalCost: forecastFinalCost.toFixed(2),
      forecastProfit: forecastProfit.toFixed(2),
      forecastProfitMarginPercent: forecastProfitMarginPercent.toFixed(2),
      isOverBudget,
      hasUnallocatedLabour,
      isProfitCalculationComplete,
      unapprovedExpenseCount: unapprovedCount,
      overdueInvoiceCount: overdueCount,
    };
  }

  /**
   * Aggregates project financial results into company-wide executive dashboard metrics
   */
  public static calculateExecutiveDashboard(
    projects: ProjectFinancialResult[],
    unapprovedExpensesTotalAmount: number | string = 0,
    unapprovedExpensesCount: number = 0,
    overdueReceivablesTotalAmount: number | string = 0,
    overdueInvoicesCount: number = 0
  ): ExecutiveDashboardSummary {
    let totalB = new Decimal(0);
    let totalC = new Decimal(0);
    let totalK = new Decimal(0);
    let totalContractValue = new Decimal(0);
    let totalInvoiced = new Decimal(0);
    let totalCollected = new Decimal(0);
    let totalForecastCost = new Decimal(0);
    let totalForecastProfit = new Decimal(0);

    let overBudgetCount = 0;
    let incompleteCount = 0;

    for (const p of projects) {
      totalB = totalB.plus(new Decimal(p.approvedBudget));
      totalC = totalC.plus(new Decimal(p.actualIncurredCost));
      totalK = totalK.plus(new Decimal(p.approvedCommitments));
      totalContractValue = totalContractValue.plus(new Decimal(p.contractValue));
      totalInvoiced = totalInvoiced.plus(new Decimal(p.invoicedRevenue));
      totalCollected = totalCollected.plus(new Decimal(p.cashCollected));
      totalForecastCost = totalForecastCost.plus(new Decimal(p.forecastFinalCost));
      totalForecastProfit = totalForecastProfit.plus(new Decimal(p.forecastProfit));

      if (p.isOverBudget) overBudgetCount++;
      if (!p.isProfitCalculationComplete) incompleteCount++;
    }

    const totalBudgetRemaining = totalB.minus(totalC);
    const totalBudgetRemainingAfterCommitments = totalB.minus(totalC).minus(totalK);
    const overallBudgetUtilisationPercent = totalB.greaterThan(0)
      ? totalC.dividedBy(totalB).times(100)
      : new Decimal(0);

    const totalOutstandingReceivables = totalInvoiced.minus(totalCollected);
    const totalActualProfit = totalInvoiced.minus(totalC);
    const overallProfitMarginPercent = totalInvoiced.greaterThan(0)
      ? totalActualProfit.dividedBy(totalInvoiced).times(100)
      : new Decimal(0);

    const overallForecastMarginPercent = totalContractValue.greaterThan(0)
      ? totalForecastProfit.dividedBy(totalContractValue).times(100)
      : new Decimal(0);

    return {
      totalApprovedBudget: totalB.toFixed(2),
      totalActualIncurredCost: totalC.toFixed(2),
      totalApprovedCommitments: totalK.toFixed(2),
      totalBudgetRemaining: totalBudgetRemaining.toFixed(2),
      totalBudgetRemainingAfterCommitments: totalBudgetRemainingAfterCommitments.toFixed(2),
      overallBudgetUtilisationPercent: overallBudgetUtilisationPercent.toFixed(2),
      totalContractValue: totalContractValue.toFixed(2),
      totalInvoicedRevenue: totalInvoiced.toFixed(2),
      totalCashCollected: totalCollected.toFixed(2),
      totalOutstandingReceivables: totalOutstandingReceivables.toFixed(2),
      totalActualProfit: totalActualProfit.toFixed(2),
      overallProfitMarginPercent: overallProfitMarginPercent.toFixed(2),
      totalForecastFinalCost: totalForecastCost.toFixed(2),
      totalForecastProfit: totalForecastProfit.toFixed(2),
      overallForecastMarginPercent: overallForecastMarginPercent.toFixed(2),
      projectsOverBudgetCount: overBudgetCount,
      projectsWithIncompleteDataCount: incompleteCount,
      totalUnapprovedExpenses: new Decimal(unapprovedExpensesTotalAmount).toFixed(2),
      unapprovedExpenseCount: unapprovedExpensesCount,
      totalOverdueReceivables: new Decimal(overdueReceivablesTotalAmount).toFixed(2),
      overdueInvoiceCount: overdueInvoicesCount,
    };
  }
}
