import { describe, expect, it } from 'vitest';
import { balanceFor, consumableChoices, monthStart, positiveDecimal, validDate } from '../src/services/operations';

describe('workshop and project input rules', () => {
  it('keeps raw and finished stock separate for the same material', () => {
    const rows = [
      { kind: 'inward', material: 'MS Plate', unit: 'KG', quantity: '100' },
      { kind: 'consumption', material: 'MS Plate', unit: 'KG', quantity: '25' },
      { kind: 'outward', material: 'MS Plate', unit: 'KG', quantity: '10' },
      { kind: 'production', material: 'MS Plate', unit: 'KG', quantity: '20' },
      { kind: 'dispatch', material: 'MS Plate', unit: 'KG', quantity: '5' },
    ];
    expect(balanceFor(rows, 'ms plate', 'kg', false).toString()).toBe('65');
    expect(balanceFor(rows, 'MS Plate', 'KG', true).toString()).toBe('15');
    expect(balanceFor(rows, 'MS Plate', 'piece', false).toString()).toBe('0');
  });
  it('validates bill months, dates and exact quantities', () => {
    expect(monthStart('2026-11')).toBe('2026-11-01');
    expect(() => monthStart('2026-13')).toThrow();
    expect(() => validDate('2026-02-30', 'Date')).toThrow();
    expect(positiveDecimal('1.125', 'Quantity')).toBe('1.125');
    expect(() => positiveDecimal('1.125', 'Amount')).toThrow();
    expect(() => positiveDecimal('-1', 'Amount')).toThrow();
  });
  it('offers required industrial consumables and welding rod units', () => {
    expect(consumableChoices['Industrial gases'].map(item => item.material)).toEqual(['LPG', 'Oxygen', 'CO2', 'Argon', 'DA (Dissolved Acetylene)']);
    expect(consumableChoices['Welding rods'].every(item => item.unit === 'KG' && item.sizes?.includes('3.15 mm'))).toBe(true);
  });
});
