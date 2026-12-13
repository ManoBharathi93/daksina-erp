import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { db } from '@/db';
import { customers, projects, users } from '@/db/schema';
import { eq, inArray, sql } from 'drizzle-orm';
import { AuthService } from '@/services/auth';
import { AuditService } from '@/services/audit';
import { RetentionService } from '@/services/retention';

export async function GET() {
  try {
    const session = await AuthService.getSession();
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized: Session required.' }, { status: 401 });
    }
    if (!['owner_admin', 'project_manager', 'accountant'].includes(session.role)) {
      return NextResponse.json({ error: 'Forbidden: Customer records are restricted.' }, { status: 403 });
    }

    let customerList = await db.select().from(customers).orderBy(customers.customerCode);
    if (session.role === 'project_manager') {
      const assigned = await db.select({ customerId: projects.customerId }).from(projects).where(eq(projects.projectManagerId, session.userId));
      const customerIds = assigned.map(row => row.customerId).filter((id): id is string => Boolean(id));
      customerList = customerIds.length ? await db.select().from(customers).where(inArray(customers.id, customerIds)).orderBy(customers.customerCode) : [];
    }

    return NextResponse.json({ customers: customerList });
  } catch (error: any) {
    console.error('[Customer List Error]', error);
    return NextResponse.json({ error: 'Failed to retrieve customers.' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await AuthService.getSession();
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized: Session required.' }, { status: 401 });
    }

    if (!AuthService.hasPermission(session.role, 'manage_projects')) {
      return NextResponse.json({ error: 'Forbidden: Insufficient privileges.' }, { status: 403 });
    }
    if (session.role === 'project_manager') {
      return NextResponse.json({ error: 'Only administrators may create customers.' }, { status: 403 });
    }

    const body = await req.json();
    const { businessName, contactPerson, phone, email, gstin, billingAddress, siteAddress, notes, createPortalAccount } = body;

    if (!businessName || !contactPerson || !phone || !billingAddress) {
      return NextResponse.json(
        { error: 'Business name, contact person, phone, and billing address are required.' },
        { status: 400 }
      );
    }

    // Auto-generate customer code (e.g. CUST-004)
    const countResult = await db.select({ count: sql<number>`count(*)` }).from(customers);
    const nextNum = (countResult[0]?.count || 0) + 1;
    const customerCode = `CUST-${String(nextNum).padStart(3, '0')}`;

    const retentionDate = RetentionService.calculateRetentionDate(8); // 8-year statutory financial retention

    const portalUsername = createPortalAccount ? `client.${customerCode.toLowerCase().replace(/[^a-z0-9]/g, '')}` : null;
    const temporaryPassword = createPortalAccount ? `Dk!${crypto.randomBytes(9).toString('base64url')}7c` : null;
    const newCustomer = await db.transaction(async (tx) => {
      let portalUserId: string | null = null;
      if (portalUsername && temporaryPassword) {
        const [portalUser] = await tx.insert(users).values({
          username: portalUsername,
          email: email || null,
          fullName: `${contactPerson} — ${businessName}`,
          passwordHash: await AuthService.hashPassword(temporaryPassword),
          role: 'customer_client',
          phone,
          isActive: true,
          mustChangePassword: true,
        }).returning({ id: users.id });
        portalUserId = portalUser.id;
      }
      const [customer] = await tx.insert(customers).values({
        portalUserId, customerCode, businessName, contactPerson, phone,
        email: email || null, gstin: gstin || null, billingAddress,
        siteAddress: siteAddress || null, notes: notes || null, retentionUntil: retentionDate,
      }).returning();
      return customer;
    });

    await AuditService.log({
      actorId: session.userId,
      actorName: session.fullName,
      action: 'CUSTOMER_CREATED',
      entityType: 'customers',
      entityId: newCustomer.id,
      reason: `Registered new corporate client "${businessName}" (${customerCode})`,
    });

    return NextResponse.json({
      success: true,
      message: `Customer ${customerCode} created successfully.`,
      customer: newCustomer,
      credentials: portalUsername && temporaryPassword ? { username: portalUsername, temporaryPassword } : null,
    });
  } catch (error: any) {
    console.error('[Customer Create Error]', error);
    return NextResponse.json({ error: error.message || 'Failed to create customer.' }, { status: 500 });
  }
}
