import { describe, expect, it } from 'vitest';
import { calculateInvoice, invoiceBalance } from '../src/services/invoice-register';

describe('monthly invoice accounting', () => {
  it('calculates GST and total from the basic amount using decimal rounding', () => {
    expect(calculateInvoice('100000', '18')).toEqual({ basic: '100000.00', rate: '18.00', gst: '18000.00', total: '118000.00' });
    expect(calculateInvoice('0.05', '5')).toEqual({ basic: '0.05', rate: '5.00', gst: '0.00', total: '0.05' });
    expect(() => calculateInvoice('100', '101')).toThrow();
    expect(() => calculateInvoice('-1', '18')).toThrow();
  });
  it('keeps partly paid invoices open until the balance reaches zero', () => {
    expect(invoiceBalance('118000.00', '0.00')).toEqual({ balance: '118000.00', status: 'Pending' });
    expect(invoiceBalance('118000.00', '50000.00')).toEqual({ balance: '68000.00', status: 'Partially received' });
    expect(invoiceBalance('118000.00', '118000.00')).toEqual({ balance: '0.00', status: 'Received' });
  });
});
