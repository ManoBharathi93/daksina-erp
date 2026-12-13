import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db';
import { employees, salaryStructures, employeeDocuments, leaveAllocations, leaveTypes } from '@/db/schema';
import { desc, eq } from 'drizzle-orm';
import { AuthService } from '@/services/auth';
import { AuditService } from '@/services/audit';
import { canManageEmployeeFile } from '@/services/employee-file-access';
import { canAccess } from '@/services/role-access';

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await AuthService.getSession();
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized: Session required.' }, { status: 401 });
    }

    const { id: employeeId } = await params;

    if (session.role !== 'employee' && !await canAccess(session, 'employees', 'read')) {
      return NextResponse.json({ error: 'Forbidden: Employee records are restricted.' }, { status: 403 });
    }

    // Enforce privacy: Frontline employee can ONLY access their own record
    if (session.role === 'employee' && session.employeeId !== employeeId) {
      return NextResponse.json({ error: 'Forbidden: You can only access your own profile.' }, { status: 403 });
    }

    const [emp] = await db
      .select()
      .from(employees)
      .where(eq(employees.id, employeeId))
      .limit(1);

    if (!emp) {
      return NextResponse.json({ error: 'Employee not found.' }, { status: 404 });
    }
    if (session.role === 'project_manager' && !await canManageEmployeeFile(session, emp))
      return NextResponse.json({ error: 'Employee not found.' }, { status: 404 });
    if (session.role === 'supervisor' && (!session.assignedSite || emp.assignedSite.trim().toLowerCase() !== session.assignedSite.trim().toLowerCase()))
      return NextResponse.json({ error: 'Employee not found.' }, { status: 404 });

    const canManageFile = await canManageEmployeeFile(session, emp);
    // Role-based field filtering: Bank details & salary structures hidden from ordinary supervisors
    const canViewFinancials =
      session.role === 'owner_admin' ||
      session.role === 'hr_manager' ||
      (session.role === 'project_manager' && canManageFile) ||
      session.role === 'payroll_manager' ||
      session.employeeId === employeeId;

    let structure = null;
    if (emp.salaryStructureId && canViewFinancials) {
      const [s] = await db
        .select()
        .from(salaryStructures)
        .where(eq(salaryStructures.id, emp.salaryStructureId))
        .limit(1);
      structure = s || null;
    }

    // Documents query with privacy: Managers cannot view bank passbooks/identity documents
    const canViewDocuments = canManageFile || session.employeeId === employeeId;
    const docs = canViewDocuments ? await db
      .select({
        id: employeeDocuments.id,
        category: employeeDocuments.category,
        documentName: employeeDocuments.documentName,
        fileName: employeeDocuments.fileName,
        fileSize: employeeDocuments.fileSize,
        mimeType: employeeDocuments.mimeType,
        documentDate: employeeDocuments.documentDate,
        expiryDate: employeeDocuments.expiryDate,
        version: employeeDocuments.version,
        previousVersionId: employeeDocuments.previousVersionId,
        createdAt: employeeDocuments.createdAt,
      })
      .from(employeeDocuments)
      .where(eq(employeeDocuments.employeeId, employeeId))
      .orderBy(desc(employeeDocuments.createdAt)) : [];

    // Leave allocations for current year
    const currentYear = new Date().getFullYear();
    const allocations = await db
      .select({
        id: leaveAllocations.id,
        year: leaveAllocations.year,
        allocatedDays: leaveAllocations.allocatedDays,
        usedDays: leaveAllocations.usedDays,
        balanceDays: leaveAllocations.balanceDays,
        leaveType: {
          id: leaveTypes.id,
          code: leaveTypes.code,
          name: leaveTypes.name,
        },
      })
      .from(leaveAllocations)
      .innerJoin(leaveTypes, eq(leaveAllocations.leaveTypeId, leaveTypes.id))
      .where(eq(leaveAllocations.employeeId, employeeId));

    const responseData = {
      ...emp,
      bankAccountNumber: canViewFinancials ? emp.bankAccountNumber : 'REDACTED (Restricted)',
      bankIfsc: canViewFinancials ? emp.bankIfsc : 'REDACTED',
      panNumber: canViewFinancials ? emp.panNumber : 'REDACTED',
      uanNumber: canViewFinancials ? emp.uanNumber : 'REDACTED',
      salaryStructure: structure,
      documents: docs,
      canManageDocuments: canManageFile || session.employeeId === employeeId,
      canEditProfile: await canAccess(session, 'employees', 'update') && (session.role !== 'project_manager' || canManageFile),
      canEditAssignment: session.role === 'owner_admin',
      canManagePay: AuthService.hasPermission(session.role, 'manage_employees') || (session.role === 'project_manager' && canManageFile),
      leaveAllocations: allocations,
    };

    return NextResponse.json({ employee: responseData });
  } catch (error: any) {
    console.error('[Employee Detail Error]', error);
    return NextResponse.json({ error: 'Failed to retrieve employee profile.' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await AuthService.getSession();
    if (!session) return NextResponse.json({ error: 'Sign in required.' }, { status: 401 });
    if (!await canAccess(session, 'employees', 'update')) {
      return NextResponse.json({ error: 'Your role cannot edit employee profiles.' }, { status: 403 });
    }
    const { id } = await params;
    const [employee] = await db.select().from(employees).where(eq(employees.id, id)).limit(1);
    if (!employee) return NextResponse.json({ error: 'Employee not found.' }, { status: 404 });
    if (session.role === 'project_manager' && !(await canManageEmployeeFile(session, employee))) return NextResponse.json({ error: 'This employee is outside your assigned projects.' }, { status: 403 });
    if (session.role === 'supervisor' && (!session.assignedSite || employee.assignedSite.trim().toLowerCase() !== session.assignedSite.trim().toLowerCase())) return NextResponse.json({ error: 'This employee is outside your assigned site.' }, { status: 403 });
    const body = await req.json();
    const fields = ['firstName', 'lastName', 'phone', 'email', 'emergencyContact', 'designation', 'department', 'assignedSite'] as const;
    const required = new Set(['firstName', 'lastName', 'phone', 'designation', 'department', 'assignedSite']);
    const changes: Record<string, string | null> = {};
    for (const field of fields) {
      if (!(field in body)) continue;
      if (typeof body[field] !== 'string') return NextResponse.json({ error: `${field} must be text.` }, { status: 400 });
      const value = body[field].trim();
      if (required.has(field) && !value) return NextResponse.json({ error: `${field} is required.` }, { status: 400 });
      if (value.length > 200) return NextResponse.json({ error: `${field} is too long.` }, { status: 400 });
      changes[field] = value || null;
    }
    if (!Object.keys(changes).length) return NextResponse.json({ error: 'No profile changes supplied.' }, { status: 400 });
    if (session.role !== 'owner_admin' && 'assignedSite' in changes && changes.assignedSite !== employee.assignedSite) {
      return NextResponse.json({ error: 'Only an administrator can change an employee site assignment.' }, { status: 403 });
    }
    const oldValues = Object.fromEntries(Object.keys(changes).map((field) => [field, employee[field as keyof typeof employee]]));
    const [updated] = await db.update(employees).set({ ...changes, updatedAt: new Date() }).where(eq(employees.id, id)).returning();
    await AuditService.log({ actorId: session.userId, actorName: session.fullName, action: 'EMPLOYEE_PROFILE_UPDATED', entityType: 'employees', entityId: id, oldValues, newValues: changes, reason: 'Updated employee profile' });
    return NextResponse.json({ employee: updated });
  } catch (error) {
    console.error('[Employee Profile Update]', error);
    return NextResponse.json({ error: 'Unable to save employee profile.' }, { status: 500 });
  }
}
