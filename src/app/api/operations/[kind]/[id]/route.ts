import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { eq, sql } from 'drizzle-orm';
import { db } from '@/db';
import { workshopBills, workshopMovements, projectConsumables, projectTransportation, projectExpenses, projects } from '@/db/schema';
import { AuthService } from '@/services/auth';
import { AuditService } from '@/services/audit';
import { getStorageProvider, validateUploadedFile } from '@/services/storage';
import { balanceFor, monthStart, positiveDecimal, requiredText, validDate } from '@/services/operations';
import { canAccessProject } from '@/services/daily-report-access';

export const runtime = 'nodejs';
type Context = { params: Promise<{ kind: string; id: string }> };
const tables = { bill: workshopBills, movement: workshopMovements, consumable: projectConsumables, transport: projectTransportation };
type Kind = keyof typeof tables;
const isKind = (value: string): value is Kind => Object.hasOwn(tables, value);
const optional = (form: FormData, key: string) => String(form.get(key) || '').trim() || null;
const reasonFor = (form: FormData) => { const reason = requiredText(form.get('reason'), 'Reason for correction', 500); if (reason.length < 5) throw new Error('Explain the correction in at least 5 characters.'); return reason; };
const errorResponse = (error: unknown) => NextResponse.json({ error: error instanceof Error ? error.message : 'Could not update record.' }, { status: 400 });

async function projectExists(projectId: string, session?: Awaited<ReturnType<typeof AuthService.getSession>>) {
  const [project] = await db.select().from(projects).where(eq(projects.id, projectId)).limit(1);
  if (!project || (session && !canAccessProject(session, project))) throw new Error('Choose an assigned project.');
}

function validateStock(rows: { kind: string; material: string; unit: string; quantity: string }[]) {
  for (const row of rows) {
    if (balanceFor(rows, row.material, row.unit, false).isNegative() || balanceFor(rows, row.material, row.unit, true).isNegative())
      throw new Error('This correction would leave a negative workshop stock balance. Correct dependent movements first.');
  }
}

export async function PATCH(req: NextRequest, context: Context) {
  const session = await AuthService.getSession();
  if (!session) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });
  if (!['owner_admin', 'project_manager'].includes(session.role)) return NextResponse.json({ error: 'Only administrators and project managers can edit these records.' }, { status: 403 });
  const { kind, id } = await context.params;
  if (!isKind(kind) || !/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: 'Invalid record.' }, { status: 400 });
  if (['bill', 'movement'].includes(kind) && session.role !== 'owner_admin') return NextResponse.json({ error: 'Workshop records are restricted to administrators.' }, { status: 403 });
  const form = await req.formData();
  let newKey: string | null = null;
  try {
    const reason = reasonFor(form);
    let old: Record<string, unknown> | undefined;
    let updated: Record<string, unknown> | undefined;
    if (kind === 'bill') {
      const [previous] = await db.select().from(workshopBills).where(eq(workshopBills.id, id)).limit(1);
      if (!previous) return NextResponse.json({ error: 'Record not found.' }, { status: 404 });
      const billMonth = monthStart(form.get('billMonth'));
      const amount = positiveDecimal(form.get('amount'), 'Amount');
      const status = String(form.get('status') || 'unpaid');
      if (!['paid', 'unpaid'].includes(status)) throw new Error('Choose a valid payment status.');
      const paymentDate = status === 'paid' ? validDate(form.get('paymentDate'), 'Payment date') : null;
      old = previous;
      [updated] = await db.update(workshopBills).set({ billMonth, amount, status, paymentDate, notes: optional(form, 'notes') }).where(eq(workshopBills.id, id)).returning();
    } else if (kind === 'movement') {
      const movement = requiredText(form.get('movement'), 'Movement');
      if (!['inward', 'outward', 'consumption', 'production', 'dispatch'].includes(movement)) throw new Error('Choose a valid movement.');
      const material = requiredText(form.get('material'), 'Material');
      const unit = requiredText(form.get('unit'), 'Unit', 30);
      const quantity = positiveDecimal(form.get('quantity'), 'Quantity');
      const entryDate = validDate(form.get('entryDate'), 'Entry date');
      const supplier = movement === 'inward' ? requiredText(form.get('supplier'), 'Supplier') : optional(form, 'supplier');
      const invoiceNumber = movement === 'inward' ? requiredText(form.get('invoiceNumber'), 'Invoice number') : optional(form, 'invoiceNumber');
      const amount = movement === 'inward' ? positiveDecimal(form.get('amount'), 'Amount') : optional(form, 'amount') ? positiveDecimal(form.get('amount'), 'Amount', true) : null;
      const projectId = optional(form, 'projectId');
      if (movement === 'outward' && !projectId) throw new Error('Choose a project / site for material outward.');
      if (projectId) await projectExists(projectId, session);
      const result = await db.transaction(async tx => {
        await tx.execute(sql`SELECT pg_advisory_xact_lock(1948303)`);
        const [previous] = await tx.select().from(workshopMovements).where(eq(workshopMovements.id, id)).limit(1);
        if (!previous) throw new Error('Record not found.');
        const rows = await tx.select({ id: workshopMovements.id, kind: workshopMovements.kind, material: workshopMovements.material, unit: workshopMovements.unit, quantity: workshopMovements.quantity }).from(workshopMovements);
        validateStock(rows.filter(row => row.id !== id).concat([{ id, kind: movement, material, unit, quantity }]));
        const [saved] = await tx.update(workshopMovements).set({ kind: movement, material, materialType: optional(form, 'materialType'), quantity, unit, entryDate, supplier, invoiceNumber, amount, batchReference: optional(form, 'batchReference'), projectId, notes: optional(form, 'notes') }).where(eq(workshopMovements.id, id)).returning();
        return { previous, saved };
      });
      old = result.previous; updated = result.saved;
    } else {
      const projectId = requiredText(form.get('projectId'), 'Project', 36);
      await projectExists(projectId, session);
      const amount = positiveDecimal(form.get('amount'), 'Amount', kind === 'consumable');
      const notes = optional(form, 'notes');
      if (kind === 'consumable') {
        const category = requiredText(form.get('category'), 'Category');
        const material = requiredText(form.get('material'), 'Material');
        const specification = optional(form, 'specification');
        const quantity = positiveDecimal(form.get('quantity'), 'Quantity');
        const unit = requiredText(form.get('unit'), 'Unit', 30);
        const entryDate = validDate(form.get('entryDate'), 'Entry date');
        if (category === 'Welding rods' && unit.toUpperCase() !== 'KG') throw new Error('Welding rods must be recorded in KG.');
        const result = await db.transaction(async tx => {
          const [previous] = await tx.select().from(projectConsumables).where(eq(projectConsumables.id, id)).limit(1);
          if (!previous) throw new Error('Record not found.');
          await projectExists(previous.projectId, session);
          const [saved] = await tx.update(projectConsumables).set({ projectId, category, material, specification, quantity, unit, entryDate, amount, notes }).where(eq(projectConsumables.id, id)).returning();
          await tx.update(projectExpenses).set({ projectId, expenseDate: entryDate, category: 'consumables_' + category.toLowerCase().replace(/[^a-z0-9]+/g, '_'), description: `${quantity} ${unit} ${material}${specification ? ' · ' + specification : ''}${notes ? ': ' + notes : ''}`, taxableAmount: amount, totalAmount: amount, updatedAt: new Date(), status: session.role === 'owner_admin' ? 'approved' : 'pending_approval', approvedBy: session.role === 'owner_admin' ? session.userId : null, approvedAt: session.role === 'owner_admin' ? new Date() : null }).where(eq(projectExpenses.id, previous.expenseId));
          return { previous, saved };
        });
        old = result.previous; updated = result.saved;
      } else {
        const invoiceNumber = requiredText(form.get('invoiceNumber'), 'Invoice number');
        const invoiceDate = validDate(form.get('invoiceDate'), 'Invoice date');
        const transportDate = validDate(form.get('transportDate'), 'Transportation date');
        const transporter = requiredText(form.get('transporter'), 'Transporter');
        const vehicleNumber = requiredText(form.get('vehicleNumber'), 'Vehicle number', 40);
        const file = form.get('invoiceFile');
        if (file instanceof File && file.size) {
          const buffer = Buffer.from(await file.arrayBuffer());
          const checked = validateUploadedFile(buffer, file.type, file.name);
          if (!checked.valid) throw new Error(checked.error || 'Invalid invoice file.');
          newKey = `transport-invoices/${new Date().getFullYear()}/${crypto.randomUUID()}`;
          await getStorageProvider().saveFile(newKey, buffer, checked.detectedMime || file.type);
        }
        const result = await db.transaction(async tx => {
          const [previous] = await tx.select().from(projectTransportation).where(eq(projectTransportation.id, id)).limit(1);
          if (!previous) throw new Error('Record not found.');
          await projectExists(previous.projectId, session);
          const invoiceStorageKey = newKey || previous.invoiceStorageKey;
          const [saved] = await tx.update(projectTransportation).set({ projectId, invoiceNumber, invoiceDate, transportDate, transporter, vehicleNumber, amount, notes, invoiceStorageKey, invoiceFileName: newKey && file instanceof File ? file.name : previous.invoiceFileName }).where(eq(projectTransportation.id, id)).returning();
          await tx.update(projectExpenses).set({ projectId, expenseDate: transportDate, category: 'transport_freight', vendorName: transporter, invoiceReference: invoiceNumber, description: `Transport ${vehicleNumber}${notes ? ': ' + notes : ''}`, taxableAmount: amount, totalAmount: amount, receiptStorageKey: invoiceStorageKey, updatedAt: new Date(), status: session.role === 'owner_admin' ? 'approved' : 'pending_approval', approvedBy: session.role === 'owner_admin' ? session.userId : null, approvedAt: session.role === 'owner_admin' ? new Date() : null }).where(eq(projectExpenses.id, previous.expenseId));
          return { previous, saved };
        });
        old = result.previous; updated = result.saved;
        // Retain replaced copies for the statutory retention period; the current record points to the latest.
      }
    }
    await AuditService.log({ actorId: session.userId, actorName: session.fullName, action: `OPERATIONS_${kind.toUpperCase()}_EDITED`, entityType: kind, entityId: id, oldValues: old, newValues: updated, reason });
    return NextResponse.json({ success: true, record: updated });
  } catch (error) {
    if (newKey) await getStorageProvider().deleteFile(newKey).catch(() => undefined);
    return errorResponse(error);
  }
}

export async function DELETE(req: NextRequest, context: Context) {
  const session = await AuthService.getSession();
  if (!session) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });
  if (session.role !== 'owner_admin') return NextResponse.json({ error: 'Only administrators can delete records.' }, { status: 403 });
  const { kind, id } = await context.params;
  if (!isKind(kind) || !/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: 'Invalid record.' }, { status: 400 });
  try {
    const form = await req.formData();
    const reason = reasonFor(form);
    let old: Record<string, unknown>;
    if (kind === 'movement') {
      old = await db.transaction(async tx => {
        await tx.execute(sql`SELECT pg_advisory_xact_lock(1948303)`);
        const [previous] = await tx.select().from(workshopMovements).where(eq(workshopMovements.id, id)).limit(1);
        if (!previous) throw new Error('Record not found.');
        const rows = await tx.select({ id: workshopMovements.id, kind: workshopMovements.kind, material: workshopMovements.material, unit: workshopMovements.unit, quantity: workshopMovements.quantity }).from(workshopMovements);
        validateStock(rows.filter(row => row.id !== id));
        await tx.delete(workshopMovements).where(eq(workshopMovements.id, id));
        return previous;
      });
    } else if (kind === 'bill') {
      const [previous] = await db.delete(workshopBills).where(eq(workshopBills.id, id)).returning();
      if (!previous) throw new Error('Record not found.'); old = previous;
    } else {
      old = await db.transaction(async tx => {
        const [previous] = kind === 'consumable' ? await tx.delete(projectConsumables).where(eq(projectConsumables.id, id)).returning() : await tx.delete(projectTransportation).where(eq(projectTransportation.id, id)).returning();
        if (!previous) throw new Error('Record not found.');
        await tx.delete(projectExpenses).where(eq(projectExpenses.id, previous.expenseId));
        return previous;
      });
    }
    await AuditService.log({ actorId: session.userId, actorName: session.fullName, action: `OPERATIONS_${kind.toUpperCase()}_DELETED`, entityType: kind, entityId: id, oldValues: old, reason });
    return NextResponse.json({ success: true });
  } catch (error) { return errorResponse(error); }
}
