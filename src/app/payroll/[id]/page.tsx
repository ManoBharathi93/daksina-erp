'use client';

import React, { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import { AppShell } from '@/components/layout/AppShell';
import Link from 'next/link';
import {
  Banknote,
  Calendar,
  CheckCircle2,
  Clock,
  ArrowLeft,
  Calculator,
  ShieldCheck,
  CreditCard,
  Printer,
  AlertCircle,
  FileText,
  Lock,
} from 'lucide-react';

export default function PayrollDetailPage() {
  const params = useParams();
  const periodId = params.id as string;

  const [period, setPeriod] = useState<any | null>(null);
  const [payslips, setPayslips] = useState<any[]>([]);
  const [payments, setPayments] = useState<any[]>([]);
  const [missingPayEmployees, setMissingPayEmployees] = useState<Array<{ id: string; employeeCode: string; firstName: string; lastName: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [calculating, setCalculating] = useState(false);
  const [transitioning, setTransitioning] = useState(false);
  const [message, setMessage] = useState<{ type: string; text: string } | null>(null);

  // Payment disbursement modal
  const [paymentModal, setPaymentModal] = useState<any | null>(null);
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().split('T')[0]);
  const [paymentMode, setPaymentMode] = useState('neft_rtgs');
  const [referenceNumber, setReferenceNumber] = useState('');
  const [payAmount, setPayAmount] = useState('');
  const [recordingPayment, setRecordingPayment] = useState(false);

  // Payslip view/print modal
  const [selectedPayslip, setSelectedPayslip] = useState<any | null>(null);

  const fetchPayrollDetails = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/payroll/${periodId}`);
      if (res.ok) {
        const data = await res.json();
        setPeriod(data.period);
        setPayslips(data.payslips || []);
        setPayments(data.payments || []);
        setMissingPayEmployees(data.missingPayEmployees || []);
      }
    } catch {
      // Ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (periodId) {
      fetchPayrollDetails();
    }
  }, [periodId]);

  const handleCalculate = async () => {
    setCalculating(true);
    setMessage(null);
    try {
      const res = await fetch(`/api/payroll/${periodId}/calculate`, {
        method: 'POST',
      });
      const data = await res.json();
      if (!res.ok) {
        setMessage({ type: 'error', text: data.error || 'Failed to calculate payroll.' });
      } else {
        setMessage({ type: 'success', text: data.message || 'Payroll calculated successfully!' });
        fetchPayrollDetails();
      }
    } catch {
      setMessage({ type: 'error', text: 'Network connection failed.' });
    } finally {
      setCalculating(false);
    }
  };

  const handleStateTransition = async (targetState: string, reason?: string) => {
    setTransitioning(true);
    setMessage(null);
    try {
      const res = await fetch(`/api/payroll/${periodId}/transition`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetState, reason }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMessage({ type: 'error', text: data.error || 'State transition failed.' });
      } else {
        setMessage({ type: 'success', text: data.message || `State changed to ${targetState}.` });
        fetchPayrollDetails();
      }
    } catch {
      setMessage({ type: 'error', text: 'Network connection failed.' });
    } finally {
      setTransitioning(false);
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentModal || !referenceNumber || !payAmount) {
      return;
    }

    setRecordingPayment(true);
    try {
      const res = await fetch('/api/payroll/payment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          payslipId: paymentModal.id,
          paymentDate,
          paymentMode,
          referenceNumber,
          amountPaid: payAmount,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setMessage({ type: 'error', text: data.error || 'Failed to record payment.' });
      } else {
        setMessage({ type: 'success', text: data.message || 'Payment recorded successfully.' });
        setPaymentModal(null);
        setReferenceNumber('');
        setPayAmount('');
        fetchPayrollDetails();
      }
    } catch {
      setMessage({ type: 'error', text: 'Network error recording payment.' });
    } finally {
      setRecordingPayment(false);
    }
  };

  const formatINR = (val: string | number) => {
    const num = Number(val) || 0;
    return '₹' + num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };

  const monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
  ];

  const steps = ['draft', 'calculated', 'reviewed', 'approved', 'paid', 'closed'];

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Back Link */}
        <Link
          href="/payroll"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-zinc-500 hover:text-[#BC2229] transition"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Payroll Runs</span>
        </Link>

        {loading ? (
          <div className="flex h-64 items-center justify-center">
            <div className="h-8 w-8 animate-spin rounded-full border-4 border-[#BC2229] border-t-transparent" />
          </div>
        ) : !period ? (
          <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-[#BC2229]">
            Payroll period not found.
          </div>
        ) : (
          <>
            {/* Period Header */}
            <div className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm md:p-8">
              <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-xs uppercase tracking-wider text-[#BC2229]">
                      Monthly Payroll Run
                    </span>
                    <span className="rounded bg-zinc-100 px-2.5 py-0.5 text-xs font-bold text-zinc-700 uppercase">
                      {period.status}
                    </span>
                  </div>
                  <h1 className="mt-2 text-2xl font-black text-[#424143] md:text-3xl">
                    {monthNames[period.periodMonth - 1]} {period.periodYear}
                  </h1>
                  <p className="text-xs text-zinc-500 font-mono mt-0.5">
                    {period.startDate} to {period.endDate} • {period.totalCalendarDays} Days ({period.workingDays} Working Days)
                  </p>
                </div>

                {/* Lifecycle Action Buttons */}
                <div className="flex flex-wrap items-center gap-2">
                  {period.status === 'draft' && (
                    <button
                      onClick={handleCalculate}
                      disabled={calculating || missingPayEmployees.length > 0}
                      className="inline-flex items-center gap-2 rounded-xl bg-[#BC2229] px-4 py-2.5 text-xs font-bold text-white shadow hover:bg-[#A71D23] transition disabled:opacity-50"
                    >
                      <Calculator className="h-4 w-4" />
                      <span>{calculating ? 'Calculating...' : 'Run Payroll Calculation'}</span>
                    </button>
                  )}

                  {period.status === 'calculated' && (
                    <>
                      <button
                        onClick={handleCalculate}
                        disabled={calculating || missingPayEmployees.length > 0}
                        className="rounded-xl border border-zinc-300 bg-white px-3 py-2 text-xs font-bold text-zinc-700 hover:bg-zinc-50"
                      >
                        {calculating ? 'Recalculating...' : 'Recalculate'}
                      </button>
                      <button
                        onClick={() => handleStateTransition('reviewed', 'Reviewed by payroll admin.')}
                        disabled={transitioning}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2.5 text-xs font-bold text-white shadow hover:bg-amber-700"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        <span>Mark Reviewed</span>
                      </button>
                    </>
                  )}

                  {period.status === 'reviewed' && (
                    <button
                      onClick={() => handleStateTransition('approved', 'Approved by authorized officer.')}
                      disabled={transitioning}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white shadow hover:bg-emerald-700"
                    >
                      <ShieldCheck className="h-4 w-4" />
                      <span>Approve Payroll</span>
                    </button>
                  )}

                  {period.status === 'approved' && (
                    <button
                      onClick={() => handleStateTransition('paid', 'Disbursements completed.')}
                      disabled={transitioning || Number(period.outstandingTotal) > 0}
                      title={Number(period.outstandingTotal) > 0 ? 'Record all salary payments before marking this payroll paid.' : undefined}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-purple-700 px-4 py-2.5 text-xs font-bold text-white shadow hover:bg-purple-800"
                    >
                      <Banknote className="h-4 w-4" />
                      <span>Mark Paid</span>
                    </button>
                  )}

                  {period.status === 'paid' && (
                    <button
                      onClick={() => handleStateTransition('closed', 'Statutory closed.')}
                      disabled={transitioning}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-800 px-4 py-2.5 text-xs font-bold text-white shadow hover:bg-black"
                    >
                      <Lock className="h-4 w-4" />
                      <span>Close Period</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Lifecycle Progress Stepper */}
              <div className="mt-8 border-t border-zinc-100 pt-6">
                <div className="flex items-center justify-between text-xs">
                  {steps.map((st, idx) => {
                    const currentIdx = steps.indexOf(period.status);
                    const isPassed = currentIdx >= idx;
                    const isCurrent = currentIdx === idx;

                    return (
                      <div key={st} className="flex flex-col items-center flex-1">
                        <div
                          className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold transition ${
                            isCurrent
                              ? 'bg-[#BC2229] text-white ring-4 ring-red-100'
                              : isPassed
                              ? 'bg-emerald-600 text-white'
                              : 'bg-zinc-200 text-zinc-500'
                          }`}
                        >
                          {idx + 1}
                        </div>
                        <span className={`mt-2 text-[11px] font-bold uppercase tracking-wider ${
                          isCurrent ? 'text-[#BC2229]' : isPassed ? 'text-emerald-700' : 'text-zinc-400'
                        }`}>
                          {st}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {message && (
                <div
                  className={`mt-4 flex items-center gap-2 rounded-xl p-3 text-xs font-medium ${
                    message.type === 'success'
                      ? 'border border-emerald-200 bg-emerald-50 text-emerald-800'
                      : 'border border-red-200 bg-red-50 text-red-800'
                  }`}
                >
                  {message.type === 'success' ? <CheckCircle2 className="h-4 w-4" /> : <AlertCircle className="h-4 w-4" />}
                  <span>{message.text}</span>
                </div>
              )}
              {missingPayEmployees.length > 0 && ['draft', 'calculated'].includes(period.status) && (
                <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
                  <p className="font-bold">Pay details needed for {missingPayEmployees.length} active employee{missingPayEmployees.length === 1 ? '' : 's'}</p>
                  <p className="mt-1 text-xs">Open each profile, choose Set pay, enter a monthly salary or daily wage, and return here to calculate. Payroll will include all active employees once these rates are saved.</p>
                  <div className="mt-3 flex max-h-36 flex-wrap gap-2 overflow-y-auto">
                    {missingPayEmployees.map((employee) => <Link key={employee.id} href={`/employees/${employee.id}`} className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-950 hover:border-amber-600 hover:underline">{employee.employeeCode} · {employee.firstName} {employee.lastName} →</Link>)}
                  </div>
                </div>
              )}
            </div>

            {/* Financial Summary Cards */}
            <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
              <div className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm">
                <span className="text-xs font-bold text-zinc-500 uppercase">Gross Earnings</span>
                <p className="mt-2 text-2xl font-black text-zinc-800">{formatINR(period.grossTotal)}</p>
                <span className="text-[11px] text-zinc-400">Total payable wages</span>
              </div>

              <div className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm">
                <span className="text-xs font-bold text-zinc-500 uppercase">Total Deductions</span>
                <p className="mt-2 text-2xl font-black text-red-600">{formatINR(period.deductionsTotal)}</p>
                <span className="text-[11px] text-zinc-400">PF + ESI + PT + Advances</span>
              </div>

              <div className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm">
                <span className="text-xs font-bold text-zinc-500 uppercase">Net Payable</span>
                <p className="mt-2 text-2xl font-black text-purple-700">{formatINR(period.netPayableTotal)}</p>
                <span className="text-[11px] text-zinc-400">Disbursement liability</span>
              </div>

              <div className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm">
                <span className="text-xs font-bold text-zinc-500 uppercase">Settled (Paid)</span>
                <p className="mt-2 text-2xl font-black text-emerald-700">{formatINR(period.paidTotal)}</p>
                <span className="text-[11px] text-zinc-400">Outstanding: {formatINR(period.outstandingTotal)}</span>
              </div>
            </div>

            {/* Payslips Table */}
            <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-sm">
              <div className="border-b border-zinc-200 bg-[#2A2A2B] px-6 py-4 text-white flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-bold uppercase tracking-wider">Employee Payslip Register</h2>
                  <p className="text-xs text-zinc-400">Attendance-linked proration with statutory PF, ESI, and PT breakdown</p>
                </div>
                <span className="text-xs text-zinc-400 font-mono">{payslips.length} Employees Calculated</span>
              </div>

              {payslips.length === 0 ? (
                <div className="p-12 text-center text-sm text-zinc-500">
                  {missingPayEmployees.length ? 'Set the missing employee pay details above before calculating.' : 'No payslips calculated yet. Click "Run Payroll Calculation" to process active employees.'}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-zinc-200 bg-zinc-50 text-xs font-bold uppercase tracking-wider text-zinc-600">
                      <tr>
                        <th className="px-6 py-3">Employee</th>
                        <th className="px-4 py-3 text-center">Days (Payable/Cal)</th>
                        <th className="px-4 py-3 text-right">Basic Earned</th>
                        <th className="px-4 py-3 text-right">Gross Earnings</th>
                        <th className="px-4 py-3 text-right">PF employee</th>
                        <th className="px-4 py-3 text-right">Advance Recovery</th>
                        <th className="px-4 py-3 text-right">Total Deductions</th>
                        <th className="px-4 py-3 text-right">Net Payable</th>
                        <th className="px-4 py-3 text-right">Outstanding</th>
                        <th className="px-4 py-3 text-center">Status</th>
                        <th className="px-4 py-3 text-center">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-200">
                      {payslips.map(({ payslip: ps, employee, salaryStructure }: any) => (
                        <tr key={ps.id} className="hover:bg-zinc-50 transition">
                          <td className="px-6 py-4">
                            <p className="font-bold text-[#424143]">
                              {employee.firstName} {employee.lastName}
                            </p>
                            <span className="font-mono text-xs text-zinc-500">{employee.employeeCode}</span>
                            <span className="ml-2 text-xs text-zinc-400">• {employee.designation}</span>
                          </td>
                          <td className="px-4 py-4 text-center font-mono text-xs text-zinc-700">
                            <span className="font-bold text-emerald-700">{Number(ps.payableDays).toFixed(1)}</span>
                            <span className="text-zinc-400"> / {period.totalCalendarDays}</span>
                            {Number(ps.unpaidLeaveDays) > 0 && (
                              <span className="block text-[10px] text-red-600 font-semibold">
                                {Number(ps.unpaidLeaveDays).toFixed(1)}d LOP
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-4 text-right font-medium text-zinc-700">
                            {formatINR(ps.basicEarned)}
                          </td>
                          <td className="px-4 py-4 text-right font-bold text-zinc-900">
                            {formatINR(ps.grossEarnings)}
                          </td>
                          <td className="px-4 py-4 text-right font-mono text-xs text-zinc-600">
                            {formatINR(ps.pfEmployee)}
                          </td>
                          <td className="px-4 py-4 text-right font-medium text-orange-700">
                            {formatINR(ps.advanceRecovery)}
                          </td>
                          <td className="px-4 py-4 text-right font-medium text-red-600">
                            {formatINR(ps.totalDeductions)}
                          </td>
                          <td className="px-4 py-4 text-right font-black text-purple-700">
                            {formatINR(ps.netPayable)}
                          </td>
                          <td className="px-4 py-4 text-right font-bold text-amber-700">
                            {formatINR(ps.salaryOutstanding)}
                          </td>
                          <td className="px-4 py-4 text-center">
                            <span
                              className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                                ps.paymentStatus === 'paid'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : ps.paymentStatus === 'partially_paid'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-zinc-100 text-zinc-700'
                              }`}
                            >
                              {ps.paymentStatus.replace('_', ' ')}
                            </span>
                          </td>
                          <td className="px-4 py-4 text-center">
                            <div className="flex items-center justify-center gap-1.5">
                              {Number(ps.salaryOutstanding) > 0 && period.status === 'approved' && (
                                <button
                                  onClick={() => {
                                    setPaymentModal(ps);
                                    setPayAmount(ps.salaryOutstanding);
                                  }}
                                  className="rounded bg-emerald-600 px-2 py-1 text-xs font-bold text-white hover:bg-emerald-700"
                                >
                                  Disburse
                                </button>
                              )}
                              <button
                                onClick={() => setSelectedPayslip({ payslip: ps, employee, salaryStructure })}
                                className="rounded border border-zinc-300 bg-white px-2 py-1 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
                              >
                                View Slip
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Employee payment history */}
            <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-sm">
              <div className="bg-[#2A2A2B] px-6 py-4 text-white">
                <h2 className="text-sm font-bold uppercase tracking-wider">Payment History</h2>
                <p className="text-xs text-zinc-400">Every salary disbursement for this payroll period, including partial payments.</p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-zinc-50 text-xs font-bold uppercase text-zinc-600"><tr><th className="px-4 py-3">Employee</th><th className="px-4 py-3">Payment Date</th><th className="px-4 py-3">Mode</th><th className="px-4 py-3">Reference</th><th className="px-4 py-3 text-right">Amount Paid</th></tr></thead>
                  <tbody className="divide-y divide-zinc-100">
                    {payments.length === 0 ? <tr><td colSpan={5} className="p-8 text-center text-zinc-500">No salary payments recorded for this period.</td></tr> : payments.map(({ payment, employee }) => <tr key={payment.id}>
                      <td className="px-4 py-3 font-bold">{employee.employeeCode} — {employee.firstName} {employee.lastName}</td>
                      <td className="px-4 py-3">{payment.paymentDate}</td>
                      <td className="px-4 py-3 capitalize">{payment.paymentMode.replace('_', ' ')}</td>
                      <td className="px-4 py-3 font-mono text-xs">{payment.referenceNumber}</td>
                      <td className="px-4 py-3 text-right font-black text-emerald-700">{formatINR(payment.amountPaid)}</td>
                    </tr>)}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}

        {/* Payment Disbursement Modal */}
        {paymentModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
            <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
              <h3 className="text-lg font-bold text-[#424143]">Record Salary Disbursement</h3>
              <p className="mt-1 text-xs text-zinc-500">
                A valid payment record settles salary liability. An immutable audit record will be generated.
              </p>

              <form onSubmit={handleRecordPayment} className="mt-4 space-y-4 text-xs">
                <div>
                  <label className="block font-bold text-zinc-700 mb-1">Disbursement Date *</label>
                  <input
                    type="date"
                    required
                    value={paymentDate}
                    onChange={(e) => setPaymentDate(e.target.value)}
                    className="w-full rounded border border-zinc-300 p-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block font-bold text-zinc-700 mb-1">Payment Mode *</label>
                  <select
                    value={paymentMode}
                    onChange={(e) => setPaymentMode(e.target.value)}
                    className="w-full rounded border border-zinc-300 p-2 text-sm bg-white"
                  >
                    <option value="neft_rtgs">NEFT / RTGS Online Transfer</option>
                    <option value="bank_transfer">Direct Corporate Bank Transfer</option>
                    <option value="cheque">Bank Account Payee Cheque</option>
                    <option value="cash">Authorized Cash Disbursement</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-zinc-700 mb-1">Bank UTR / Cheque Reference # *</label>
                  <input
                    type="text"
                    required
                    value={referenceNumber}
                    onChange={(e) => setReferenceNumber(e.target.value)}
                    placeholder="e.g. UTR-HDFC261021998877"
                    className="w-full rounded border border-zinc-300 p-2 text-sm font-mono"
                  />
                  <p className="mt-1 text-[11px] text-zinc-400">
                    Mandatory banking transaction ID (UTR or Cheque Number).
                  </p>
                </div>

                <div>
                  <label className="block font-bold text-zinc-700 mb-1">Disbursement Amount (INR) *</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
                    className="w-full rounded border border-zinc-300 p-2 text-sm font-bold text-purple-700"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-4 border-t border-zinc-200">
                  <button
                    type="button"
                    onClick={() => setPaymentModal(null)}
                    className="rounded border border-zinc-300 px-4 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={recordingPayment}
                    className="rounded bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 transition disabled:opacity-50"
                  >
                    {recordingPayment ? 'Recording...' : 'Confirm Disbursement'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Printable Payslip Modal */}
        {selectedPayslip && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 overflow-y-auto">
            <div className="w-full max-w-2xl rounded-2xl bg-white p-8 shadow-2xl my-8">
              {/* Payslip Header */}
              <div className="flex items-start justify-between border-b-2 border-[#BC2229] pb-4">
                <div className="flex items-center gap-3">
                  <div className="h-12 w-12 rounded bg-zinc-900 p-1 flex items-center justify-center">
                    <img src="/branding/logo.svg" alt="Daksina" className="h-full w-full object-contain" />
                  </div>
                  <div>
                    <h2 className="text-xl font-black text-[#424143] tracking-wide">DAKSINA TECHNO FAB</h2>
                    <p className="text-xs text-zinc-500">Fabrication Specialists & Heavy Engineering Works</p>
                    <p className="text-[11px] text-zinc-400">Chennai Main Plant, Tamil Nadu, India</p>
                  </div>
                </div>

                <div className="text-right">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#BC2229] block">
                    SALARY PAYSLIP
                  </span>
                  <span className="text-sm font-bold text-zinc-800">
                    {monthNames[period.periodMonth - 1]} {period.periodYear}
                  </span>
                </div>
              </div>

              {/* Employee & Bank Details */}
              <div className="grid grid-cols-2 gap-4 py-4 border-b border-zinc-200 text-xs">
                <div>
                  <p><span className="text-zinc-400">Employee Name:</span> <span className="font-bold text-zinc-800">{selectedPayslip.employee.firstName} {selectedPayslip.employee.lastName}</span></p>
                  <p><span className="text-zinc-400">Employee Code:</span> <span className="font-mono font-bold text-[#BC2229]">{selectedPayslip.employee.employeeCode}</span></p>
                  <p><span className="text-zinc-400">Designation:</span> <span className="font-semibold">{selectedPayslip.employee.designation}</span></p>
                  <p><span className="text-zinc-400">Department:</span> <span>{selectedPayslip.employee.department}</span></p>
                </div>
                <div>
                  <p><span className="text-zinc-400">Bank Name:</span> <span>{selectedPayslip.employee.bankName || 'Not Set'}</span></p>
                  <p><span className="text-zinc-400">Account #:</span> <span className="font-mono">{selectedPayslip.employee.bankAccountNumber || 'N/A'}</span></p>
                  <p><span className="text-zinc-400">IFSC Code:</span> <span className="font-mono">{selectedPayslip.employee.bankIfsc || 'N/A'}</span></p>
                  <p><span className="text-zinc-400">PAN / UAN:</span> <span className="font-mono">{selectedPayslip.employee.panNumber || 'N/A'} / {selectedPayslip.employee.uanNumber || 'N/A'}</span></p>
                </div>
              </div>

              {/* Attendance Breakdown */}
              <div className="grid grid-cols-4 gap-2 bg-zinc-50 p-3 rounded-lg text-xs text-center my-4">
                <div>
                  <span className="text-zinc-400 block text-[11px]">Calendar Days</span>
                  <span className="font-bold text-zinc-700">{period.totalCalendarDays}</span>
                </div>
                <div>
                  <span className="text-zinc-400 block text-[11px]">Present Days</span>
                  <span className="font-bold text-zinc-700">{selectedPayslip.payslip.daysPresent}</span>
                </div>
                <div>
                  <span className="text-zinc-400 block text-[11px]">Loss of Pay (LOP)</span>
                  <span className="font-bold text-red-600">{selectedPayslip.payslip.unpaidLeaveDays}</span>
                </div>
                <div>
                  <span className="text-zinc-400 block text-[11px]">Payable Days</span>
                  <span className="font-bold text-emerald-700 text-sm">{selectedPayslip.payslip.payableDays}</span>
                </div>
              </div>

              {/* Earnings vs Deductions Table */}
              <div className="grid grid-cols-2 gap-6 text-xs">
                {/* Earnings */}
                <div>
                  <h4 className="font-bold uppercase tracking-wider text-emerald-800 border-b border-emerald-200 pb-1 mb-2">
                    Earnings
                  </h4>
                  <div className="space-y-1.5">
                    <div className="flex justify-between">
                      <span className="text-zinc-600">Basic Pay</span>
                      <span className="font-mono font-medium">{formatINR(selectedPayslip.payslip.basicEarned)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-zinc-600">Dearness Allowance (DA)</span>
                      <span className="font-mono font-medium">{formatINR(selectedPayslip.payslip.daEarned)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-zinc-600">House Rent Allowance (HRA)</span>
                      <span className="font-mono font-medium">{formatINR(selectedPayslip.payslip.hraEarned)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-zinc-600">Conveyance Allowance</span>
                      <span className="font-mono font-medium">{formatINR(selectedPayslip.payslip.conveyanceEarned)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-zinc-600">Special Allowance</span>
                      <span className="font-mono font-medium">{formatINR(selectedPayslip.payslip.specialAllowanceEarned)}</span>
                    </div>
                    {Number(selectedPayslip.payslip.overtimeEarned) > 0 && (
                      <div className="flex justify-between text-[#BC2229]">
                        <span>Overtime ({selectedPayslip.payslip.overtimeHours} hrs)</span>
                        <span className="font-mono font-bold">{formatINR(selectedPayslip.payslip.overtimeEarned)}</span>
                      </div>
                    )}
                    <div className="flex justify-between border-t border-zinc-200 pt-2 font-bold text-zinc-800">
                      <span>Gross Earnings</span>
                      <span className="font-mono">{formatINR(selectedPayslip.payslip.grossEarnings)}</span>
                    </div>
                  </div>
                </div>

                {/* Deductions */}
                <div>
                  <h4 className="font-bold uppercase tracking-wider text-red-800 border-b border-red-200 pb-1 mb-2">
                    Deductions
                  </h4>
                  <div className="space-y-1.5">
                    <div className="flex justify-between">
                      <span className="text-zinc-600">Provident Fund (PF 12%)</span>
                      <span className="font-mono font-medium">{formatINR(selectedPayslip.payslip.pfEmployee)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-zinc-600">ESI Contribution</span>
                      <span className="font-mono font-medium">{formatINR(selectedPayslip.payslip.esiEmployee)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-zinc-600">Professional Tax</span>
                      <span className="font-mono font-medium">{formatINR(selectedPayslip.payslip.professionalTax)}</span>
                    </div>
                    {Number(selectedPayslip.payslip.advanceRecovery) > 0 && (
                      <div className="flex justify-between">
                        <span className="text-zinc-600">Salary Advance Recovery</span>
                        <span className="font-mono font-medium">{formatINR(selectedPayslip.payslip.advanceRecovery)}</span>
                      </div>
                    )}
                    <div className="flex justify-between border-t border-zinc-200 pt-2 font-bold text-red-700">
                      <span>Total Deductions</span>
                      <span className="font-mono">{formatINR(selectedPayslip.payslip.totalDeductions)}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Net Salary Banner */}
              <div className="mt-6 flex items-center justify-between rounded-xl bg-[#2A2A2B] p-4 text-white">
                <div>
                  <span className="text-xs uppercase tracking-wider text-[#F89F35] font-bold block">
                    NET SALARY PAYABLE
                  </span>
                  <span className="text-xs text-zinc-400">Payment Status: {selectedPayslip.payslip.paymentStatus.toUpperCase()}</span>
                </div>
                <div className="text-right">
                  <span className="text-2xl font-black text-white font-mono">
                    {formatINR(selectedPayslip.payslip.netPayable)}
                  </span>
                </div>
              </div>

              {/* Footer */}
              <div className="mt-6 flex items-center justify-between border-t border-zinc-200 pt-4 text-[10px] text-zinc-400">
                <span>Computer generated payslip • Retain for statutory tax records (8 years)</span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => window.print()}
                    className="rounded border border-zinc-300 px-3 py-1 font-semibold text-zinc-700 hover:bg-zinc-50"
                  >
                    Print Payslip
                  </button>
                  <button
                    onClick={() => setSelectedPayslip(null)}
                    className="rounded bg-[#BC2229] px-3 py-1 font-bold text-white hover:bg-[#A71D23]"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
