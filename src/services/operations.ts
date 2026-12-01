import { Decimal } from 'decimal.js';

export const consumableChoices: Record<string, { material: string; unit: string; sizes?: string[] }[]> = {
  'Industrial gases': ['LPG', 'Oxygen', 'CO2', 'Argon', 'DA (Dissolved Acetylene)'].map(material => ({ material, unit: 'cylinder' })),
  'Welding rods': ['MS', 'SS'].map(material => ({ material, unit: 'KG', sizes: ['2.5 mm', '3.15 mm', '4 mm'] })),
  'Grinding and cutting wheels': ['AG4 grinding wheel', 'AG5 grinding wheel', 'AG7 grinding wheel', 'AG4 cutting wheel', 'AG5 cutting wheel', 'AG7 cutting wheel'].map(material => ({ material, unit: 'piece' })),
  'Safety and cutting accessories': ['Welding gloves', 'Cutting gloves', 'Cotton hand gloves', 'Welding goggles / glass', 'Cutting glass'].map(material => ({ material, unit: 'piece' })),
  'Other consumables': ['Core cutting drill bits', 'Cutting nozzles'].map(material => ({ material, unit: 'piece' })),
};

export function positiveDecimal(input: unknown, field: string, allowZero = false): string {
  let value: Decimal;
  try { value = new Decimal(String(input ?? '')); } catch { throw new Error(`${field} must be a number.`); }
  if (!value.isFinite() || (allowZero ? value.isNegative() : value.lessThanOrEqualTo(0)) || value.decimalPlaces() > (field === 'Quantity' ? 3 : 2)) throw new Error(`${field} must be a ${allowZero ? 'non-negative' : 'positive'} number with at most ${field === 'Quantity' ? 3 : 2} decimal places.`);
  return value.toFixed(field === 'Quantity' ? 3 : 2);
}
export function requiredText(input: unknown, field: string, max = 200): string {
  const value = String(input ?? '').trim();
  if (!value || value.length > max) throw new Error(`${field} is required and must be at most ${max} characters.`);
  return value;
}
export function validDate(input: unknown, field: string): string {
  const value = String(input ?? '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value) throw new Error(`${field} must be a valid date.`);
  return value;
}
export function monthStart(input: unknown): string {
  const value = String(input ?? '');
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) throw new Error('Bill month must be a valid month.');
  return value + '-01';
}
export function balanceFor(rows: { kind: string; material: string; unit: string; quantity: string }[], material: string, unit: string, finished: boolean): Decimal {
  return rows.filter(row => row.material.toLowerCase() === material.toLowerCase() && row.unit.toLowerCase() === unit.toLowerCase())
    .reduce((sum, row) => sum.plus(new Decimal(row.quantity).times((finished ? row.kind === 'production' : row.kind === 'inward') ? 1 : (finished ? row.kind === 'dispatch' : row.kind === 'consumption' || row.kind === 'outward') ? -1 : 0)), new Decimal(0));
}
