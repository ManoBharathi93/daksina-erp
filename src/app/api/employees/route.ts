import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { db } from '@/db';
import { employeeDocuments, employees, salaryStructures, users } from '@/db/schema';
import { eq, desc, sql } from 'drizzle-orm';
import { AuthService } from '@/services/auth';
import { AuditService } from '@/services/audit';
import { RetentionService } from '@/services/retention';
import { getStorageProvider, validateUploadedFile } from '@/services/storage';
import { projects } from '@/db/schema';
import { canAccessProject } from '@/services/daily-report-access';
import { canAccess, roleAccess } from '@/services/role-access';

export async function GET() {
  try {
    const session = await AuthService.getSession();
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized: Session required.' }, { status: 401 });
    }

    if (!await canAccess(session, 'employees', 'read')) {
      return NextResponse.json({ error: 'Forbidden: Insufficient permissions.' }, { status: 403 });
    }

    const employeeList = await db
      .select({
        id: employees.id,
        employeeCode: employees.employeeCode,
        firstName: employees.firstName,
        lastName: employees.lastName,
        phone: employees.phone,
        email: employees.email,
        employmentType: employees.employmentType,
        designation: employees.designation,
        department: employees.department,
        assignedSite: employees.assignedSite,
        assignedProjectId: employees.assignedProjectId,
        employmentStatus: employees.employmentStatus,
        joiningDate: employees.joiningDate,
        salaryStructure: {
          id: salaryStructures.id,
          name: salaryStructures.name,
        },
      })
      .from(employees)
      .leftJoin(salaryStructures, eq(employees.salaryStructureId, salaryStructures.id))
      .orderBy(desc(employees.createdAt));

    const allowedProjects = ['project_manager', 'supervisor'].includes(session.role) ? (await db.select().from(projects)).filter(p => canAccessProject(session, p)) : [];
    const ids = new Set(allowedProjects.map(p => p.id));
    const sites = new Set(allowedProjects.map(p => p.siteLocation.trim().toLowerCase()));
    const visibleEmployees = session.role === 'project_manager'
      ? employeeList.filter(e => e.assignedProjectId ? ids.has(e.assignedProjectId) : sites.has(e.assignedSite.trim().toLowerCase()))
      : session.role === 'supervisor'
        ? employeeList.filter(e => (e.assignedProjectId && ids.has(e.assignedProjectId)) || sites.has(e.assignedSite.trim().toLowerCase()))
        : session.role === 'hr_manager' && session.assignedSite && session.assignedSite.trim().toLowerCase() !== 'overall'
          ? employeeList.filter(e => e.assignedSite.trim().toLowerCase() === session.assignedSite!.trim().toLowerCase())
          : employeeList;
    return NextResponse.json({ employees: visibleEmployees, access: await roleAccess(session.role, 'employees') });
  } catch (error: any) {
    console.error('[Employees GET Error]', error);
    return NextResponse.json({ error: 'Failed to retrieve employees.' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await AuthService.getSession();
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized: Session required.' }, { status: 401 });
    }

    if (!await canAccess(session, 'employees', 'create')) {
      return NextResponse.json({ error: 'Forbidden: Insufficient privileges to add employees.' }, { status: 403 });
    }

    let formData: FormData;
    try {
      formData = await req.formData();
    } catch {
      return NextResponse.json({ error: 'A valid multipart employee form is required.' }, { status: 400 });
    }
    const employeePayload = formData.get('employee');
    if (typeof employeePayload !== 'string') {
      return NextResponse.json({ error: 'Employee details are required.' }, { status: 400 });
    }
    let body: {
      firstName?: string;
      lastName?: string;
      phone?: string;
      email?: string;
      emergencyContact?: string;
      employmentType?: string;
      designation?: string;
      department?: string;
      assignedSite?: string;
      assignedProjectId?: string;
      joiningDate?: string;
      salaryStructureId?: string;
      bankAccountNumber?: string;
      bankIfsc?: string;
      bankName?: string;
      panNumber?: string;
      uanNumber?: string;
      createAccount?: boolean;
    };
    try {
      body = JSON.parse(employeePayload) as typeof body;
    } catch {
      return NextResponse.json({ error: 'Employee details must be valid JSON.' }, { status: 400 });
    }
    const {
      firstName,
      lastName,
      phone,
      email,
      emergencyContact,
      employmentType,
      designation,
      department,
      assignedSite,
      assignedProjectId,
      joiningDate,
      salaryStructureId,
      bankAccountNumber,
      bankIfsc,
      bankName,
      panNumber,
      uanNumber,
      createAccount,
    } = body;
    let effectiveSite = assignedSite;
    let effectiveProjectId: string | null = null;
    if (session.role === 'project_manager') {
      const [managedProject] = assignedProjectId ? await db.select().from(projects).where(eq(projects.id, assignedProjectId)).limit(1) : [];
      if (!managedProject || !canAccessProject(session, managedProject)) return NextResponse.json({ error: 'Choose a project assigned to your account. Ask an administrator to assign the project first.' }, { status: 403 });
      effectiveSite = managedProject.siteLocation;
      effectiveProjectId = managedProject.id;
    }
    if (session.role === 'supervisor' && (!session.assignedSite || effectiveSite?.trim().toLowerCase() !== session.assignedSite.trim().toLowerCase())) {
      const [assignedProject] = assignedProjectId ? await db.select().from(projects).where(eq(projects.id, assignedProjectId)).limit(1) : [];
      if (!assignedProject || !canAccessProject(session, assignedProject)) return NextResponse.json({ error: 'Choose a project or site assigned to you.' }, { status: 403 });
      effectiveSite = assignedProject.siteLocation;
      effectiveProjectId = assignedProject.id;
    }
    if (session.role === 'hr_manager' && session.assignedSite && session.assignedSite.trim().toLowerCase() !== 'overall' && effectiveSite?.trim().toLowerCase() !== session.assignedSite.trim().toLowerCase()) {
      return NextResponse.json({ error: 'Choose your assigned site.' }, { status: 403 });
    }
    if (['supervisor', 'project_manager'].includes(session.role) && createAccount) {
      return NextResponse.json({ error: 'An administrator must create employee login accounts.' }, { status: 403 });
    }

    const documentInputs = [
      { field: 'aadhaarDocument', category: 'identity_aadhaar', name: 'Aadhaar Card', required: true },
      { field: 'panDocument', category: 'identity_pan', name: 'PAN Card', required: false },
      { field: 'drivingLicenceDocument', category: 'identity_driving_licence', name: 'Driving Licence', required: false },
      { field: 'esppDocument', category: 'identity_espp', name: 'ESPP Document', required: false },
    ] as const;
    const uploadedDocuments: Array<{
      file: File;
      category: string;
      name: string;
      buffer: Buffer;
      mimeType: string;
      storageKey: string;
    }> = [];

    for (const definition of documentInputs) {
      const value = formData.get(definition.field);
      if (!(value instanceof File) || value.size === 0) {
        if (definition.required) {
          return NextResponse.json(
            { error: `${definition.name} upload is mandatory for onboarding.` },
            { status: 400 }
          );
        }
        continue;
      }
      const buffer = Buffer.from(await value.arrayBuffer());
      const validation = validateUploadedFile(buffer, value.type, value.name);
      if (!validation.valid) {
        return NextResponse.json(
          { error: `${definition.name}: ${validation.error}` },
          { status: 400 }
        );
      }
      const extension = value.name.split('.').pop() || 'bin';
      uploadedDocuments.push({
        file: value,
        category: definition.category,
        name: definition.name,
        buffer,
        mimeType: validation.detectedMime || value.type,
        storageKey: `documents/${new Date().getFullYear()}/${crypto.randomBytes(16).toString('hex')}.${extension}`,
      });
    }

    if (!firstName || !lastName || !phone || !designation || !department || !joiningDate) {
      return NextResponse.json(
        { error: 'Required fields missing: First Name, Last Name, Phone, Designation, Department, Joining Date.' },
        { status: 400 }
      );
    }

    // Auto-generate next unique employee code (e.g. DTF-004)
    const countResult = await db.select({ count: sql<number>`count(*)` }).from(employees);
    const nextNum = (countResult[0]?.count || 0) + 1;
    const employeeCode = `DTF-${String(nextNum).padStart(3, '0')}`;

    const retentionDate = RetentionService.calculateRetentionDate(5);

    const storage = getStorageProvider();
    const temporaryPassword = createAccount ? `Dk!${crypto.randomBytes(9).toString('base64url')}7a` : null;
    const stored = [] as Array<(typeof uploadedDocuments)[number] & { sizeBytes: number; sha256: string }>;
    try {
      for (const document of uploadedDocuments) {
        const metadata = await storage.saveFile(document.storageKey, document.buffer, document.mimeType);
        stored.push({ ...document, sizeBytes: metadata.sizeBytes, sha256: metadata.sha256 });
      }

      const newEmp = await db.transaction(async (tx) => {
        let createdUserId: string | null = null;
        if (createAccount) {
          const defaultPasswordHash = await AuthService.hashPassword(temporaryPassword!);
          const [newUser] = await tx.insert(users).values({
            username: employeeCode,
            employeeCode,
            email: email || null,
            fullName: `${firstName} ${lastName}`,
            passwordHash: defaultPasswordHash,
            role: 'employee',
            phone,
            isActive: true,
          mustChangePassword: true,
          }).returning();
          createdUserId = newUser.id;
        }

        const [employee] = await tx.insert(employees).values({
          userId: createdUserId,
          employeeCode,
          firstName,
          lastName,
          phone,
          email: email || null,
          emergencyContact: emergencyContact || null,
          employmentType: employmentType || 'permanent',
          designation,
          department,
          assignedSite: effectiveSite || 'Main Plant - Chennai',
          assignedProjectId: effectiveProjectId,
          joiningDate,
          salaryStructureId: salaryStructureId || null,
          bankAccountNumber: bankAccountNumber || null,
          bankIfsc: bankIfsc || null,
          bankName: bankName || null,
          panNumber: panNumber || null,
          uanNumber: uanNumber || null,
          employmentStatus: 'active',
          retentionUntil: retentionDate,
        }).returning();

        if (stored.length > 0) {
          await tx.insert(employeeDocuments).values(stored.map((document) => ({
            employeeId: employee.id,
            category: document.category,
            documentName: document.name,
            storageKey: document.storageKey,
            fileName: document.file.name,
            fileSize: document.sizeBytes,
            mimeType: document.mimeType,
            sha256Hash: document.sha256,
            uploadedBy: session.userId,
            documentDate: joiningDate,
            retentionUntil: retentionDate,
          })));
        }
        return employee;
      });

      await AuditService.log({
      actorId: session.userId,
      actorName: session.fullName,
      action: 'EMPLOYEE_ONBOARDED',
      entityType: 'employees',
      entityId: newEmp.id,
      reason: `Onboarded new employee ${newEmp.employeeCode} (${firstName} ${lastName})`,
      });

      return NextResponse.json({
        success: true,
        message: `Employee ${employeeCode} onboarded successfully.`,
        employee: newEmp,
        credentials: temporaryPassword ? { username: employeeCode, temporaryPassword } : null,
      });
    } catch (error) {
      await Promise.allSettled(stored.map((document) => storage.deleteFile(document.storageKey)));
      throw error;
    }
  } catch (error: any) {
    console.error('[Employee Create Error]', error);
    return NextResponse.json({ error: error.message || 'Failed to onboard employee.' }, { status: 500 });
  }
}
