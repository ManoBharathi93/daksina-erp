import { Decimal } from 'decimal.js';

export function calculateInvoice(basicInput: unknown, rateInput: unknown) {
  const basic = new Decimal(String(basicInput));
  const rate = new Decimal(String(rateInput));
  if (!basic.isFinite() || basic.lte(0) || basic.decimalPlaces() > 2) throw new Error('Basic amount must be positive with at most two decimal places.');
  if (!rate.isFinite() || rate.lt(0) || rate.gt(100) || rate.decimalPlaces() > 2) throw new Error('GST percentage must be between 0 and 100 with at most two decimal places.');
  const gst = basic.times(rate).div(100).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  return { basic: basic.toFixed(2), rate: rate.toFixed(2), gst: gst.toFixed(2), total: basic.plus(gst).toFixed(2) };
}

export function invoiceBalance(total: string, received: string) {
  const balance = new Decimal(total).minus(received);
  return { balance: balance.toFixed(2), status: balance.lte(0) ? 'Received' : new Decimal(received).gt(0) ? 'Partially received' : 'Pending' };
}
