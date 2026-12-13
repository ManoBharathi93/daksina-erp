import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { db } from '@/db';
import { workshopBills, workshopMovements, projectConsumables, projectTransportation, projectExpenses, projects } from '@/db/schema';
import { desc, eq, sql } from 'drizzle-orm';
import { AuthService } from '@/services/auth';
import { AuditService } from '@/services/audit';
import { RetentionService } from '@/services/retention';
import { getStorageProvider, validateUploadedFile } from '@/services/storage';
import { balanceFor, monthStart, positiveDecimal, requiredText, validDate, consumableChoices } from '@/services/operations';
import { canAccessProject } from '@/services/daily-report-access';

export const runtime = 'nodejs';
const allowed = new Set(['owner_admin', 'project_manager', 'supervisor', 'accountant']);
function message(error: unknown) { return error instanceof Error ? error.message : 'Could not save the record.'; }

export async function GET() {
  const session = await AuthService.getSession();
  if (!session) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });
  if (!allowed.has(session.role)) return NextResponse.json({ error: 'Access denied.' }, { status: 403 });
  try {
    const [projectRows, bills, movements, consumables, transportation] = await Promise.all([
      db.select({ id: projects.id, code: projects.projectCode, name: projects.name, site: projects.siteLocation, projectManagerId: projects.projectManagerId }).from(projects).orderBy(projects.name),
      db.select().from(workshopBills).orderBy(desc(workshopBills.billMonth)),
      db.select().from(workshopMovements).orderBy(desc(workshopMovements.entryDate), desc(workshopMovements.createdAt)),
      db.select().from(projectConsumables).orderBy(desc(projectConsumables.entryDate), desc(projectConsumables.createdAt)),
      db.select().from(projectTransportation).orderBy(desc(projectTransportation.transportDate), desc(projectTransportation.createdAt)),
    ]);
    const siteProjects = projectRows.filter(p => {
      if (session.role === 'supervisor') return Boolean(session.assignedSite && p.site.toLowerCase() === session.assignedSite.toLowerCase());
      return canAccessProject(session, { projectManagerId: p.projectManagerId, siteLocation: p.site });
    });
    const ids = new Set(siteProjects.map(p => p.id));
    return NextResponse.json({ projects: siteProjects, bills: session.role === 'supervisor' ? [] : bills, movements: session.role === 'supervisor' ? [] : movements, consumables: consumables.filter(row => ids.has(row.projectId)), transportation: transportation.filter(row => ids.has(row.projectId)), choices: consumableChoices, canEdit: ['owner_admin', 'project_manager'].includes(session.role), canDelete: session.role === 'owner_admin' });
  } catch (error) { console.error('[Operations GET]', error); return NextResponse.json({ error: 'Could not load operations.' }, { status: 500 }); }
}

export async function POST(req: NextRequest) {
  const session = await AuthService.getSession();
  if (!session) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });
  if (!allowed.has(session.role)) return NextResponse.json({ error: 'Access denied.' }, { status: 403 });
  const form = await req.formData();
  const kind = String(form.get('kind') || '');
  const value = (key: string) => form.get(key);
  const optional = (key: string) => String(value(key) || '').trim() || null;
  let storedKey: string | null = null;
  try {
    if (kind === 'bill') {
      if (!['owner_admin', 'accountant'].includes(session.role)) return NextResponse.json({ error: 'Only administrators and accounts can manage EB bills.' }, { status: 403 });
      const billMonth = monthStart(value('billMonth'));
      const amount = positiveDecimal(value('amount'), 'Amount');
      const status = String(value('status') || 'unpaid');
      if (!['paid', 'unpaid'].includes(status)) throw new Error('Choose a valid payment status.');
      const paymentDate = status === 'paid' ? validDate(value('paymentDate'), 'Payment date') : null;
      const [row] = await db.insert(workshopBills).values({ billMonth, amount, status, paymentDate, notes: optional('notes'), createdBy: session.userId })
        .onConflictDoUpdate({ target: workshopBills.billMonth, set: { amount, status, paymentDate, notes: optional('notes') } }).returning();
      await AuditService.log({ actorId: session.userId, actorName: session.fullName, action: 'WORKSHOP_EB_BILL_SAVED', entityType: 'workshop_bills', entityId: row.id, reason: `${billMonth}: ${amount}, ${status}` });
      return NextResponse.json({ success: true, record: row });
    }
    if (kind === 'movement') {
      if (!['owner_admin', 'project_manager'].includes(session.role)) return NextResponse.json({ error: 'Workshop stock is managed by administrators and project managers.' }, { status: 403 });
      const movement = requiredText(value('movement'), 'Movement');
      if (!['inward', 'outward', 'consumption', 'production', 'dispatch'].includes(movement)) throw new Error('Choose a valid movement.');
      const material = requiredText(value('material'), 'Material');
      const unit = requiredText(value('unit'), 'Unit', 30);
      const quantity = positiveDecimal(value('quantity'), 'Quantity');
      const entryDate = validDate(value('entryDate'), 'Entry date');
      const supplier = movement === 'inward' ? requiredText(value('supplier'), 'Supplier') : optional('supplier');
      const invoiceNumber = movement === 'inward' ? requiredText(value('invoiceNumber'), 'Invoice number') : optional('invoiceNumber');
      const amount = movement === 'inward' ? positiveDecimal(value('amount'), 'Amount') : optional('amount') ? positiveDecimal(value('amount'), 'Amount', true) : null;
      const projectId = optional('projectId');
      if (movement === 'outward' && !projectId) throw new Error('Choose a project / site for material outward.');
      if (projectId && !(await db.select({ id: projects.id }).from(projects).where(eq(projects.id, projectId)).limit(1)).length) throw new Error('Choose an existing project.');
      const row = await db.transaction(async tx => {
        await tx.execute(sql`SELECT pg_advisory_xact_lock(1948303)`);
        if (movement === 'consumption' || movement === 'outward' || movement === 'dispatch') {
          const history = await tx.select({ kind: workshopMovements.kind, material: workshopMovements.material, unit: workshopMovements.unit, quantity: workshopMovements.quantity }).from(workshopMovements);
          if (balanceFor(history, material, unit, movement === 'dispatch').lessThan(quantity)) throw new Error('Insufficient workshop stock for this movement.');
        }
        const [saved] = await tx.insert(workshopMovements).values({ kind: movement, material, materialType: optional('materialType'), quantity, unit, entryDate, supplier, invoiceNumber, amount, batchReference: optional('batchReference'), projectId, notes: optional('notes'), createdBy: session.userId }).returning();
        return saved;
      });
      await AuditService.log({ actorId: session.userId, actorName: session.fullName, action: 'WORKSHOP_MOVEMENT_RECORDED', entityType: 'workshop_movements', entityId: row.id, reason: `${movement}: ${quantity} ${unit} ${material}` });
      return NextResponse.json({ success: true, record: row });
    }
    if (kind !== 'consumable' && kind !== 'transport') throw new Error('Choose a record type.');
    if (!['owner_admin', 'project_manager', 'supervisor'].includes(session.role)) return NextResponse.json({ error: 'Only project staff can record project costs.' }, { status: 403 });
    const projectId = requiredText(value('projectId'), 'Project', 36);
    const [project] = await db.select({ id: projects.id, site: projects.siteLocation, projectManagerId: projects.projectManagerId }).from(projects).where(eq(projects.id, projectId)).limit(1);
    if (!project) throw new Error('Choose an existing project.');
    if (session.role === 'supervisor' && (!session.assignedSite || project.site.toLowerCase() !== session.assignedSite.toLowerCase())) throw new Error('Choose a project at your assigned site.');
    if (session.role === 'project_manager' && !canAccessProject(session, { projectManagerId: project.projectManagerId, siteLocation: project.site })) throw new Error('Choose an assigned project.');
    const amount = positiveDecimal(value('amount'), 'Amount', kind === 'consumable');
    const notes = optional('notes');
    const entryDate = validDate(value(kind === 'transport' ? 'transportDate' : 'entryDate'), kind === 'transport' ? 'Transportation date' : 'Entry date');
    let category = '', material = '', quantity = '', unit = '', specification = '', invoiceNumber = '', invoiceDate = '', transporter = '', vehicleNumber = '';
    if (kind === 'consumable') {
      category = requiredText(value('category'), 'Category'); material = requiredText(value('material'), 'Material');
      quantity = positiveDecimal(value('quantity'), 'Quantity'); unit = requiredText(value('unit'), 'Unit', 30);
      specification = String(value('specification') || '').trim();
      if (category === 'Welding rods' && unit.toUpperCase() !== 'KG') throw new Error('Welding rods must be recorded in KG.');
    } else {
      invoiceNumber = requiredText(value('invoiceNumber'), 'Invoice number'); invoiceDate = validDate(value('invoiceDate'), 'Invoice date');
      transporter = requiredText(value('transporter'), 'Transporter'); vehicleNumber = requiredText(value('vehicleNumber'), 'Vehicle number', 40);
      const file = value('invoiceFile');
      if (file instanceof File && file.size) {
        const buffer = Buffer.from(await file.arrayBuffer());
        const checked = validateUploadedFile(buffer, file.type, file.name);
        if (!checked.valid) throw new Error(checked.error || 'Invalid invoice file.');
        storedKey = `transport-invoices/${new Date().getFullYear()}/${crypto.randomUUID()}`;
        await getStorageProvider().saveFile(storedKey, buffer, checked.detectedMime || file.type);
      }
    }
    const record = await db.transaction(async tx => {
      const [expense] = await tx.insert(projectExpenses).values({ projectId, expenseDate: entryDate,
        category: kind === 'transport' ? 'transport_freight' : 'consumables_' + category.toLowerCase().replace(/[^a-z0-9]+/g, '_'),
        vendorName: kind === 'transport' ? transporter : 'Workshop / project consumables',
        invoiceReference: kind === 'transport' ? invoiceNumber : null,
        description: kind === 'transport' ? `Transport ${vehicleNumber}${notes ? ': ' + notes : ''}` : `${quantity} ${unit} ${material}${specification ? ' · ' + specification : ''}${notes ? ': ' + notes : ''}`,
        taxableAmount: amount, taxAmount: '0.00', totalAmount: amount, status: session.role === 'owner_admin' ? 'approved' : 'pending_approval',
        approvedBy: session.role === 'owner_admin' ? session.userId : null, approvedAt: session.role === 'owner_admin' ? new Date() : null,
        receiptStorageKey: storedKey, retentionUntil: RetentionService.calculateRetentionDate(8) }).returning();
      if (kind === 'consumable') {
        const [saved] = await tx.insert(projectConsumables).values({ projectId, category, material, specification: specification || null, quantity, unit, entryDate, amount, notes, expenseId: expense.id, createdBy: session.userId }).returning();
        return saved;
      }
      const [saved] = await tx.insert(projectTransportation).values({ projectId, invoiceNumber, invoiceDate, transportDate: entryDate, amount, transporter, vehicleNumber, invoiceStorageKey: storedKey, invoiceFileName: value('invoiceFile') instanceof File ? (value('invoiceFile') as File).name : null, notes, expenseId: expense.id, createdBy: session.userId }).returning();
      return saved;
    });
    await AuditService.log({ actorId: session.userId, actorName: session.fullName, action: kind === 'transport' ? 'PROJECT_TRANSPORT_RECORDED' : 'PROJECT_CONSUMABLE_RECORDED', entityType: kind === 'transport' ? 'project_transportation' : 'project_consumables', entityId: record.id, reason: `${projectId}: ${amount}` });
    return NextResponse.json({ success: true, record });
  } catch (error) {
    if (storedKey) await getStorageProvider().deleteFile(storedKey).catch(() => undefined);
    const detail = message(error);
    if (!/required|valid|positive|stock|existing|assigned|KG|at most|non-negative|number/i.test(detail)) console.error('[Operations POST]', error);
    return NextResponse.json({ error: detail }, { status: /duplicate key/i.test(detail) ? 409 : 400 });
  }
}
