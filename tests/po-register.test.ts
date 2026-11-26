import { describe, expect, it } from 'vitest';
import { calculatePo, csvCell, parsePoAmount, validMonth } from '../src/services/po-register';

describe('customer PO register calculations', () => {
  it('keeps original and additional amounts separate and rounds GST correctly', () => {
    expect(calculatePo('2500000.00', '500000.00', '18')).toEqual({ basic: '2500000.00', additions: '500000.00', revised: '3000000.00', gst: '540000.00', total: '3540000.00', rate: '18.00' });
    expect(calculatePo('0.05', '0.00', '5').gst).toBe('0.00');
    expect(calculatePo('0.10', '0.00', '5').gst).toBe('0.01');
  });
  it('rejects invalid amounts and months', () => {
    expect(() => parsePoAmount('-1')).toThrow();
    expect(() => calculatePo('100', '-1', '18')).toThrow();
    expect(() => calculatePo('100', '0', '101')).toThrow();
    expect(() => validMonth('2026-13')).toThrow();
    expect(validMonth('2026-12')).toEqual({ start: '2026-12-01', end: '2027-01-01' });
  });
  it('escapes spreadsheet formulas and quotes in exports', () => {
    expect(csvCell('=1+1')).toBe('"\'=1+1"');
    expect(csvCell('A "test"')).toBe('"A ""test"""');
  });
});
