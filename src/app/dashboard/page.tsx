'use client';

import React, { useEffect, useState } from 'react';
import { AppShell } from '@/components/layout/AppShell';
import Link from 'next/link';
import {
  TrendingUp,
  AlertTriangle,
  Receipt,
  Banknote,
  Briefcase,
  Clock,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  ArrowUpRight,
  ShieldCheck,
} from 'lucide-react';

interface DashboardSummary {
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
  totalPayrollNetPayable: string;
  totalPayrollPaid: string;
  totalPayrollOutstanding: string;
}

interface ProjectFinancial {
  projectId: string;
  projectCode: string;
  projectName: string;
  approvedBudget: string;
  actualIncurredCost: string;
  approvedCommitments: string;
  budgetRemaining: string;
  budgetUtilisationPercent: string;
  contractValue: string;
  invoicedRevenue: string;
  cashCollected: string;
  outstandingReceivables: string;
  actualProfit: string;
  actualProfitMarginPercent: string;
  forecastFinalCost: string;
  forecastProfit: string;
  forecastProfitMarginPercent: string;
  isOverBudget: boolean;
  hasUnallocatedLabour: boolean;
  isProfitCalculationComplete: boolean;
  unapprovedExpenseCount: number;
  overdueInvoiceCount: number;
}

export default function DashboardPage() {
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [projects, setProjects] = useState<ProjectFinancial[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchDashboardData = async () => {
    try {
      const res = await fetch('/api/dashboard');
      if (!res.ok) {
        throw new Error('Failed to load dashboard data');
      }
      const data = await res.json();
      setSummary(data.summary);
      setProjects(data.projects || []);
    } catch (err: any) {
      setError(err.message || 'Error loading dashboard');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const formatINR = (val: string | number) => {
    const num = Number(val) || 0;
    return '₹' + num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <h1 className="text-2xl font-black tracking-tight text-[#424143] md:text-3xl">
              Executive Financial Operations
            </h1>
            <p className="mt-1 text-sm text-zinc-500">
              Daksina Techno Fab • Reconciled persistent ledger metrics • Zero estimates on live actuals
            </p>
          </div>

          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 border border-emerald-200">
              <ShieldCheck className="h-4 w-4" />
              <span>Decimal.js Exact Engine</span>
            </span>
          </div>
        </div>

        {error && (
          <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-[#BC2229]">
            <AlertCircle className="h-5 w-5" />
            <span>{error}</span>
          </div>
        )}

        {loading ? (
          <div className="flex h-64 items-center justify-center">
            <div className="h-8 w-8 animate-spin rounded-full border-4 border-[#BC2229] border-t-transparent" />
          </div>
        ) : summary ? (
          <>
            {/* Critical Operational Alerts Banner */}
            {(summary.projectsWithIncompleteDataCount > 0 ||
              summary.projectsOverBudgetCount > 0 ||
              summary.unapprovedExpenseCount > 0) && (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                {summary.projectsWithIncompleteDataCount > 0 && (
                  <div className="flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 shadow-sm">
                    <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
                    <div className="text-xs">
                      <p className="font-bold text-amber-900">
                        {summary.projectsWithIncompleteDataCount} Project(s) with Incomplete Labour Cost
                      </p>
                      <p className="mt-0.5 text-amber-700">
                        Unallocated labour costs are excluded from profit calculations to prevent distorted margins.
                      </p>
                    </div>
                  </div>
                )}

                {summary.projectsOverBudgetCount > 0 && (
                  <div className="flex items-start gap-3 rounded-xl border border-red-300 bg-red-50 p-4 shadow-sm">
                    <AlertCircle className="h-5 w-5 text-red-600 shrink-0 mt-0.5" />
                    <div className="text-xs">
                      <p className="font-bold text-red-900">
                        {summary.projectsOverBudgetCount} Project(s) Over Approved Budget
                      </p>
                      <p className="mt-0.5 text-red-700">
                        Actual costs have exceeded current approved budget revisions.
                      </p>
                    </div>
                  </div>
                )}

                {summary.unapprovedExpenseCount > 0 && (
                  <div className="flex items-start gap-3 rounded-xl border border-blue-300 bg-blue-50 p-4 shadow-sm">
                    <Clock className="h-5 w-5 text-blue-600 shrink-0 mt-0.5" />
                    <div className="text-xs">
                      <p className="font-bold text-blue-900">
                        {summary.unapprovedExpenseCount} Expense(s) Awaiting Approval ({formatINR(summary.totalUnapprovedExpenses)})
                      </p>
                      <p className="mt-0.5 text-blue-700">
                        Pending project expenses are excluded from actual incurred costs until approved.
                      </p>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Core Financial KPI Grid */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {/* Card 1: Approved Budget */}
              <div className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between text-xs text-zinc-500">
                  <span className="font-semibold uppercase tracking-wider">Approved Budget (B)</span>
                  <span className="rounded bg-zinc-100 px-2 py-0.5 text-[10px] text-zinc-600">Approved Base</span>
                </div>
                <p className="mt-2 text-2xl font-extrabold text-[#424143]">
                  {formatINR(summary.totalApprovedBudget)}
                </p>
                <p className="mt-1 text-xs text-zinc-500">
                  Contract Value: <span className="font-semibold">{formatINR(summary.totalContractValue)}</span>
                </p>
              </div>

              {/* Card 2: Actual Incurred Cost */}
              <div className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between text-xs text-zinc-500">
                  <span className="font-semibold uppercase tracking-wider">Actual Incurred (C)</span>
                  <span className="rounded bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                    {summary.overallBudgetUtilisationPercent}% Utilised
                  </span>
                </div>
                <p className="mt-2 text-2xl font-extrabold text-[#BC2229]">
                  {formatINR(summary.totalActualIncurredCost)}
                </p>
                <p className="mt-1 text-xs text-zinc-500">
                  Remaining: <span className="font-semibold text-emerald-700">{formatINR(summary.totalBudgetRemaining)}</span>
                </p>
              </div>

              {/* Card 3: Approved Commitments */}
              <div className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between text-xs text-zinc-500">
                  <span className="font-semibold uppercase tracking-wider">Commitments (K)</span>
                  <span className="rounded bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                    Active POs
                  </span>
                </div>
                <p className="mt-2 text-2xl font-extrabold text-[#F89F35]">
                  {formatINR(summary.totalApprovedCommitments)}
                </p>
                <p className="mt-1 text-xs text-zinc-500">
                  Remaining after POs: <span className="font-semibold">{formatINR(summary.totalBudgetRemainingAfterCommitments)}</span>
                </p>
              </div>

              {/* Card 4: Invoiced vs Collected */}
              <div className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between text-xs text-zinc-500">
                  <span className="font-semibold uppercase tracking-wider">Receivables</span>
                  <span className="rounded bg-blue-100 px-2 py-0.5 text-[10px] font-bold text-blue-800">
                    GST Invoiced
                  </span>
                </div>
                <p className="mt-2 text-2xl font-extrabold text-blue-700">
                  {formatINR(summary.totalOutstandingReceivables)}
                </p>
                <p className="mt-1 text-xs text-zinc-500">
                  Collected: <span className="font-semibold text-emerald-700">{formatINR(summary.totalCashCollected)}</span> / {formatINR(summary.totalInvoicedRevenue)}
                </p>
              </div>
            </div>

            {/* Profit & Forecast Grid */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {/* Actual Project Profit */}
              <div className="rounded-xl border border-zinc-200 bg-white p-6 shadow-sm">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-500">
                      Actual Profit (R - C)
                    </h3>
                    <p className="mt-2 text-2xl font-black text-emerald-700">
                      {formatINR(summary.totalActualProfit)}
                    </p>
                  </div>
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                    <TrendingUp className="h-6 w-6" />
                  </div>
                </div>
                <div className="mt-3 flex items-center justify-between border-t border-zinc-100 pt-3 text-xs">
                  <span className="text-zinc-500">Actual Margin</span>
                  <span className="font-bold text-emerald-700">{summary.overallProfitMarginPercent}%</span>
                </div>
                <p className="mt-1 text-[11px] text-zinc-400">
                  Derived from valid recorded invoices minus actual incurred expenses and labour.
                </p>
              </div>

              {/* Forecast Completion Profit */}
              <div className="rounded-xl border border-zinc-200 bg-white p-6 shadow-sm">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-500">
                      Forecast Project Profit
                    </h3>
                    <p className="mt-2 text-2xl font-black text-[#424143]">
                      {formatINR(summary.totalForecastProfit)}
                    </p>
                  </div>
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-zinc-100 text-[#424143]">
                    <Briefcase className="h-6 w-6" />
                  </div>
                </div>
                <div className="mt-3 flex items-center justify-between border-t border-zinc-100 pt-3 text-xs">
                  <span className="text-zinc-500">Forecast Margin</span>
                  <span className="font-bold text-zinc-700">{summary.overallForecastMarginPercent}%</span>
                </div>
                <p className="mt-1 text-[11px] text-zinc-400">
                  Based on Contract Value ₹{formatINR(summary.totalContractValue)} minus Forecast Final Cost ₹{formatINR(summary.totalForecastFinalCost)}.
                </p>
              </div>

              {/* Payroll Operations Summary */}
              <div className="rounded-xl border border-zinc-200 bg-white p-6 shadow-sm">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-500">
                      Payroll Disbursements
                    </h3>
                    <p className="mt-2 text-2xl font-black text-purple-700">
                      {formatINR(summary.totalPayrollNetPayable)}
                    </p>
                  </div>
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-purple-50 text-purple-700">
                    <Banknote className="h-6 w-6" />
                  </div>
                </div>
                <div className="mt-3 flex items-center justify-between border-t border-zinc-100 pt-3 text-xs">
                  <span className="text-zinc-500">Disbursed (Settled)</span>
                  <span className="font-bold text-emerald-700">{formatINR(summary.totalPayrollPaid)}</span>
                </div>
                <p className="mt-1 text-[11px] text-zinc-400">
                  Outstanding Salary: <span className="font-semibold text-purple-700">{formatINR(summary.totalPayrollOutstanding)}</span> (Settles liability, distinct from project cost).
                </p>
              </div>
            </div>

            {/* Project Financial Breakdown Table */}
            <div className="rounded-xl border border-zinc-200 bg-white shadow-sm overflow-hidden">
              <div className="border-b border-zinc-200 bg-[#2A2A2B] px-6 py-4 flex items-center justify-between text-white">
                <div>
                  <h2 className="text-base font-bold">Industrial Project Financial Ledger</h2>
                  <p className="text-xs text-zinc-400">Project-level reconciliation of budget, commitments, invoices, and margin</p>
                </div>
                <Link
                  href="/projects"
                  className="inline-flex items-center gap-1.5 rounded bg-[#BC2229] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#A71D23] transition"
                >
                  <span>Manage Projects</span>
                  <ArrowUpRight className="h-4 w-4" />
                </Link>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-zinc-200 bg-zinc-50 text-xs font-bold uppercase tracking-wider text-zinc-600">
                    <tr>
                      <th className="px-6 py-3">Project</th>
                      <th className="px-4 py-3 text-right">Approved Budget</th>
                      <th className="px-4 py-3 text-right">Incurred (C)</th>
                      <th className="px-4 py-3 text-right">Remaining (B-C)</th>
                      <th className="px-4 py-3 text-right">Invoiced (R)</th>
                      <th className="px-4 py-3 text-right">Collected</th>
                      <th className="px-4 py-3 text-right">Profit (R-C)</th>
                      <th className="px-4 py-3 text-center">Status</th>
                      <th className="px-4 py-3 text-center">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200">
                    {projects.map((proj) => (
                      <tr key={proj.projectId} className="hover:bg-zinc-50 transition">
                        <td className="px-6 py-4">
                          <p className="font-bold text-[#424143]">{proj.projectName}</p>
                          <span className="font-mono text-xs text-zinc-500">{proj.projectCode}</span>
                          {proj.hasUnallocatedLabour && (
                            <span className="ml-2 inline-flex items-center gap-1 rounded bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                              <AlertTriangle className="h-3 w-3" />
                              Labour Unallocated
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-4 text-right font-medium text-zinc-700">
                          {formatINR(proj.approvedBudget)}
                        </td>
                        <td className="px-4 py-4 text-right font-semibold text-[#BC2229]">
                          {formatINR(proj.actualIncurredCost)}
                          <span className="block text-[11px] font-normal text-zinc-500">
                            {proj.budgetUtilisationPercent}%
                          </span>
                        </td>
                        <td className={`px-4 py-4 text-right font-semibold ${
                          Number(proj.budgetRemaining) < 0 ? 'text-red-600' : 'text-emerald-700'
                        }`}>
                          {formatINR(proj.budgetRemaining)}
                        </td>
                        <td className="px-4 py-4 text-right font-medium text-zinc-700">
                          {formatINR(proj.invoicedRevenue)}
                        </td>
                        <td className="px-4 py-4 text-right font-medium text-emerald-700">
                          {formatINR(proj.cashCollected)}
                        </td>
                        <td className="px-4 py-4 text-right font-bold text-emerald-800">
                          {proj.isProfitCalculationComplete ? (
                            <>
                              {formatINR(proj.actualProfit)}
                              <span className="block text-[11px] font-normal text-emerald-600">
                                {proj.actualProfitMarginPercent}%
                              </span>
                            </>
                          ) : (
                            <span className="text-xs text-amber-700 font-semibold" title="Labour not fully allocated">
                              Incomplete
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-4 text-center">
                          {proj.isOverBudget ? (
                            <span className="inline-flex rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-bold text-red-800">
                              Over Budget
                            </span>
                          ) : (
                            <span className="inline-flex rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                              On Track
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-4 text-center">
                          <Link
                            href={`/projects/${proj.projectId}`}
                            className="inline-flex items-center gap-1 rounded border border-zinc-300 bg-white px-2.5 py-1 text-xs font-semibold text-zinc-700 hover:bg-zinc-100"
                          >
                            <span>Drill-down</span>
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        ) : null}
      </div>
    </AppShell>
  );
}
