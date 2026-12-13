import { Decimal } from 'decimal.js';
import { and, desc, gte, inArray, lt } from 'drizzle-orm';
import { db } from '@/db';
import { customerPoAdditions, customerPurchaseOrders, customers, projects } from '@/db/schema';
import type { UserSession } from './auth';
import { canAccessProject } from './daily-report-access';

export const poRoles = new Set(['owner_admin', 'accountant', 'project_manager']);
export const poStatuses = new Set(['active', 'pending', 'completed', 'cancelled']);

export function validMonth(value: string) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) throw new Error('Choose a valid month.');
  const next = new Date(`${value}-01T00:00:00Z`);
  next.setUTCMonth(next.getUTCMonth() + 1);
  return { start: `${value}-01`, end: next.toISOString().slice(0, 10) };
}

export function calculatePo(basicInput: string, additionsInput: string, rateInput: string) {
  const basic = new Decimal(basicInput), additions = new Decimal(additionsInput), rate = new Decimal(rateInput);
  if (![basic, additions, rate].every(v => v.isFinite()) || basic.lte(0) || additions.lt(0) || rate.lt(0) || rate.gt(100) || [basic, additions, rate].some(v => v.decimalPlaces() > 2)) throw new Error('Enter valid PO values and GST (0–100%) with at most two decimal places.');
  const revised = basic.plus(additions);
  const gst = revised.times(rate).div(100).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  return { basic: basic.toFixed(2), additions: additions.toFixed(2), revised: revised.toFixed(2), gst: gst.toFixed(2), total: revised.plus(gst).toFixed(2), rate: rate.toFixed(2) };
}

export function parsePoAmount(value: unknown) {
  const amount = new Decimal(String(value));
  if (!amount.isFinite() || amount.lte(0) || amount.decimalPlaces() > 2) throw new Error('Additional PO amount must be positive with at most two decimal places.');
  return amount.toFixed(2);
}

export async function getPoRegister(session: UserSession, month: string, customerId = '', search = '') {
  const { start, end } = validMonth(month);
  const [allCustomers, allProjects, orders] = await Promise.all([
    db.select({ id: customers.id, name: customers.businessName }).from(customers).orderBy(customers.businessName),
    db.select({ id: projects.id, name: projects.name, code: projects.projectCode, siteLocation: projects.siteLocation, customerId: projects.customerId, managerId: projects.projectManagerId }).from(projects).orderBy(projects.name),
    db.select().from(customerPurchaseOrders).where(and(gte(customerPurchaseOrders.poDate, start), lt(customerPurchaseOrders.poDate, end))).orderBy(desc(customerPurchaseOrders.poDate), desc(customerPurchaseOrders.createdAt)),
  ]);
  const allowedProjects = allProjects.filter(p => canAccessProject(session, { projectManagerId: p.managerId, siteLocation: p.siteLocation }));
  const allowedIds = new Set(allowedProjects.map(p => p.id));
  const visible = orders.filter(o => allowedIds.has(o.projectId));
  const additions = visible.length ? await db.select().from(customerPoAdditions).where(inArray(customerPoAdditions.poId, visible.map(o => o.id))).orderBy(desc(customerPoAdditions.additionDate), desc(customerPoAdditions.createdAt)) : [];
  const names = new Map(allCustomers.map(c => [c.id, c.name]));
  const projectNames = new Map(allProjects.map(p => [p.id, p]));
  const needle = search.trim().toLocaleLowerCase();
  const entries = visible.filter(o => (!customerId || o.customerId === customerId) && (!needle || [o.poNumber, names.get(o.customerId), projectNames.get(o.projectId)?.name, o.siteLocation].some(v => v?.toLocaleLowerCase().includes(needle)))).map(o => {
    const history = additions.filter(a => a.poId === o.id);
    const added = history.reduce((sum, a) => sum.plus(a.amount), new Decimal(0));
    return { ...o, customerName: names.get(o.customerId) || 'Unknown customer', projectName: projectNames.get(o.projectId)?.name || 'Unknown project', projectCode: projectNames.get(o.projectId)?.code || '', additions: history, amounts: calculatePo(o.basicValue, added.toFixed(2), o.gstPercent) };
  });
  const sum = (key: 'basic' | 'additions' | 'revised' | 'total') => entries.filter(e => e.status !== 'cancelled').reduce((v, e) => v.plus(e.amounts[key]), new Decimal(0)).toFixed(2);
  return { entries, customers: allCustomers.filter(c => allowedProjects.some(p => p.customerId === c.id)), projects: allowedProjects, summary: { count: entries.length, basic: sum('basic'), additions: sum('additions'), revised: sum('revised'), active: entries.filter(e => e.status === 'active').length, completed: entries.filter(e => e.status === 'completed').length } };
}

export function csvCell(value: string | number) {
  const text = String(value);
  // Spreadsheet applications execute cells beginning with these characters.
  const safe = /^[\s]*[=+@\-]/.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
}
