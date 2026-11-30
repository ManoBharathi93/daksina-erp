import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db';
import { employees, salaryStructures, employeeDocuments, leaveAllocations, leaveTypes } from '@/db/schema';
import { eq } from 'drizzle-orm';
import { AuthService } from '@/services/auth';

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

    if (session.role !== 'employee' && !AuthService.hasPermission(session.role, 'view_employees')) {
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

    // Role-based field filtering: Bank details & salary structures hidden from ordinary supervisors
    const canViewFinancials =
      session.role === 'owner_admin' ||
      session.role === 'hr_manager' ||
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
    const canViewDocuments = session.role === 'owner_admin' || session.role === 'hr_manager' || session.employeeId === employeeId;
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
        createdAt: employeeDocuments.createdAt,
      })
      .from(employeeDocuments)
      .where(eq(employeeDocuments.employeeId, employeeId)) : [];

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
      canManageDocuments: canViewDocuments,
      canManagePay: AuthService.hasPermission(session.role, 'manage_employees'),
      leaveAllocations: allocations,
    };

    return NextResponse.json({ employee: responseData });
  } catch (error: any) {
    console.error('[Employee Detail Error]', error);
    return NextResponse.json({ error: 'Failed to retrieve employee profile.' }, { status: 500 });
  }
}
