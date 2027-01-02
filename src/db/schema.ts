import {
  pgTable,
  uuid,
  text,
  boolean,
  timestamp,
  date,
  integer,
  numeric,
  uniqueIndex,
  index,
  check,
  customType,
} from 'drizzle-orm/pg-core';
import { relations, sql } from 'drizzle-orm';

const bytea = customType<{ data: Buffer; driverData: Buffer }>({ dataType: () => 'bytea' });
export const trialFiles = pgTable('trial_files', {
  key: text('key').primaryKey(), content: bytea('content').notNull(),
  sizeBytes: integer('size_bytes').notNull(), mimeType: text('mime_type').notNull(), sha256: text('sha256').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, table => [check('trial_files_size_check', sql`${table.sizeBytes} >= 0 AND ${table.sizeBytes} <= 10485760 AND ${table.sizeBytes} = octet_length(${table.content})`)]);

export const websiteEnquiries = pgTable('website_enquiries', {
  id: uuid('id').primaryKey().defaultRandom(),
  submissionKey: uuid('submission_key').notNull().unique(),
  name: text('name').notNull(), company: text('company').notNull(),
  email: text('email').notNull(), service: text('service').notNull(), message: text('message').notNull(),
  status: text('status').notNull().default('new'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});
export const websiteEnquiryHistory = pgTable('website_enquiry_history', {
  id: uuid('id').primaryKey().defaultRandom(),
  enquiryId: uuid('enquiry_id').notNull().references(() => websiteEnquiries.id, { onDelete: 'cascade' }),
  actorId: uuid('actor_id').notNull().references(() => users.id),
  actorName: text('actor_name').notNull(), status: text('status').notNull(), note: text('note').notNull().default(''),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

// ==============================================================================
// 1. AUTHENTICATION & USERS
// ==============================================================================

export const users = pgTable(
  'users',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    employeeCode: text('employee_code').unique(),
    username: text('username').unique().notNull(),
    email: text('email').unique(),
    passwordHash: text('password_hash').notNull(),
    fullName: text('full_name').notNull(),
    role: text('role').notNull().default('employee'), // owner_admin | hr_manager | payroll_manager | project_manager | supervisor | accountant | employee
    phone: text('phone'),
    isActive: boolean('is_active').notNull().default(true),
    archivedAt: timestamp('archived_at', { withTimezone: true }),
    mustChangePassword: boolean('must_change_password').notNull().default(false),
    passwordChangedAt: timestamp('password_changed_at', { withTimezone: true }),
    mfaEnabled: boolean('mfa_enabled').notNull().default(false),
    mfaSecret: text('mfa_secret'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_users_username').on(table.username),
    index('idx_users_emp_code').on(table.employeeCode),
    index('idx_users_role').on(table.role),
    check('users_role_check', sql`${table.role} IN ('owner_admin', 'hr_manager', 'payroll_manager', 'project_manager', 'supervisor', 'accountant', 'employee', 'customer_client')`),
  ]
);

export const dashboardLayouts = pgTable('dashboard_layouts', {
  userId: uuid('user_id').primaryKey().references(() => users.id, { onDelete: 'cascade' }),
  widgets: text('widgets').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const rolePermissions = pgTable('role_permissions', {
  role: text('role').notNull(),
  module: text('module').notNull(),
  canRead: boolean('can_read').notNull().default(false),
  canCreate: boolean('can_create').notNull().default(false),
  canUpdate: boolean('can_update').notNull().default(false),
  updatedBy: uuid('updated_by').references(() => users.id),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, table => [uniqueIndex('role_permissions_role_module').on(table.role, table.module)]);

export const passwordRecoveryCodes = pgTable('password_recovery_codes', {
  userId: uuid('user_id').primaryKey().references(() => users.id, { onDelete: 'cascade' }),
  codeHash: text('code_hash').notNull(),
  passwordVersion: text('password_version').notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const passwordRecoveryAttempts = pgTable('password_recovery_attempts', {
  scopeHash: text('scope_hash').primaryKey(),
  attempts: integer('attempts').notNull(),
  resetsAt: timestamp('resets_at', { withTimezone: true }).notNull(),
}, table => [index('idx_password_recovery_attempts_reset').on(table.resetsAt)]);

export const sessions = pgTable(
  'sessions',
  {
    id: text('id').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
  },
  (table) => [
    index('idx_sessions_user').on(table.userId),
    index('idx_sessions_expires').on(table.expiresAt),
  ]
);

// ==============================================================================
// 2. EMPLOYEES & WORKFORCE
// ==============================================================================

export const employees = pgTable(
  'employees',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    employeeCode: text('employee_code').unique().notNull(),
    firstName: text('first_name').notNull(),
    lastName: text('last_name').notNull(),
    email: text('email'),
    phone: text('phone').notNull(),
    emergencyContact: text('emergency_contact'),
    dateOfBirth: date('date_of_birth'),
    gender: text('gender'),
    joiningDate: date('joining_date').notNull(),
    employmentType: text('employment_type').notNull(), // permanent | contract | daily_wage | probation
    designation: text('designation').notNull(),
    department: text('department').notNull(),
    assignedSite: text('assigned_site').notNull().default('Main Plant - Chennai'),
    assignedProjectId: uuid('assigned_project_id'),
    reportingManagerId: uuid('reporting_manager_id'),
    workShift: text('work_shift').notNull().default('general'),
    employmentStatus: text('employment_status').notNull().default('active'), // active | on_leave | resigned | terminated | retired
    offboardingDate: date('offboarding_date'),
    salaryStructureId: uuid('salary_structure_id'),
    bankAccountNumber: text('bank_account_number'),
    bankIfsc: text('bank_ifsc'),
    bankName: text('bank_name'),
    panNumber: text('pan_number'),
    uanNumber: text('uan_number'),
    esiNumber: text('esi_number'),
    // Five-year data retention fields
    retentionUntil: date('retention_until'),
    legalHold: boolean('legal_hold').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_emp_code').on(table.employeeCode),
    uniqueIndex('idx_employee_user_unique').on(table.userId),
    index('idx_emp_status').on(table.employmentStatus),
    index('idx_emp_dept').on(table.department),
  ]
);

// ==============================================================================
// 3. SECURE EMPLOYEE DOCUMENTS
// ==============================================================================

export const employeeDocuments = pgTable(
  'employee_documents',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    employeeId: uuid('employee_id')
      .notNull()
      .references(() => employees.id, { onDelete: 'cascade' }),
    category: text('category').notNull(), // identity_aadhaar | identity_pan | identity_driving_licence | identity_espp | employment_contract | bank_passbook | certificate_qualification | medical_fitness | safety_induction | other
    documentName: text('document_name').notNull(),
    storageKey: text('storage_key').unique().notNull(),
    fileName: text('file_name').notNull(),
    fileSize: integer('file_size').notNull(),
    mimeType: text('mime_type').notNull(),
    sha256Hash: text('sha256_hash').notNull(),
    uploadedBy: uuid('uploaded_by')
      .notNull()
      .references(() => users.id),
    documentDate: date('document_date').notNull(),
    expiryDate: date('expiry_date'),
    notes: text('notes'),
    version: integer('version').notNull().default(1),
    previousVersionId: uuid('previous_version_id'),
    retentionUntil: date('retention_until'),
    legalHold: boolean('legal_hold').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_docs_employee').on(table.employeeId),
    index('idx_docs_category').on(table.category),
    index('idx_docs_expiry').on(table.expiryDate),
  ]
);

// ==============================================================================
// 4. SHIFTS & PHOTO-BASED ATTENDANCE
// ==============================================================================

export const shifts = pgTable('shifts', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  startTime: text('start_time').notNull(), // e.g. "08:30"
  endTime: text('end_time').notNull(), // e.g. "17:30"
  gracePeriodMinutes: integer('grace_period_minutes').notNull().default(15),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const attendanceRecords = pgTable(
  'attendance_records',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    employeeId: uuid('employee_id')
      .notNull()
      .references(() => employees.id, { onDelete: 'cascade' }),
    shiftId: uuid('shift_id').references(() => shifts.id, { onDelete: 'set null' }),
    attendanceDate: date('attendance_date').notNull(),
    checkType: text('check_type').notNull().default('in'), // in | out
    serverReceivedAt: timestamp('server_received_at', { withTimezone: true }).notNull(),
    exifCaptureTime: timestamp('exif_capture_time', { withTimezone: true }),
    captureTimezoneStatus: text('capture_timezone_status').notNull().default('none'), // verified | detected_utc_offset | missing | unsupported
    timestampDifferenceSeconds: integer('timestamp_difference_seconds'),
    photoStorageKey: text('photo_storage_key').notNull(),
    photoSha256: text('photo_sha256').notNull(),
    metadataStatus: text('metadata_status').notNull().default('missing'), // present | missing | invalid
    reviewStatus: text('review_status').notNull().default('approved'), // auto_approved | flagged | approved | rejected
    flagReason: text('flag_reason'),
    reviewedBy: uuid('reviewed_by').references(() => users.id),
    reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
    reviewNotes: text('review_notes'),
    isCorrected: boolean('is_corrected').notNull().default(false),
    correctedBy: uuid('corrected_by').references(() => users.id),
    correctionReason: text('correction_reason'),
    retentionUntil: date('retention_until'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('idx_att_unique_daily_check').on(
      table.employeeId,
      table.attendanceDate,
      table.checkType
    ),
    index('idx_att_date').on(table.attendanceDate),
    index('idx_att_review_status').on(table.reviewStatus),
  ]
);

// ==============================================================================
// 5. LEAVE MANAGEMENT
// ==============================================================================

export const leaveTypes = pgTable('leave_types', {
  id: uuid('id').primaryKey().defaultRandom(),
  code: text('code').unique().notNull(), // EL | CL | SL | LOP
  name: text('name').notNull(),
  annualQuota: numeric('annual_quota', { precision: 5, scale: 2 }).notNull().default('0.00'),
  isPaid: boolean('is_paid').notNull().default(true),
  carryForwardMax: numeric('carry_forward_max', { precision: 5, scale: 2 }).notNull().default('0.00'),
  isEncashable: boolean('is_encashable').notNull().default(false),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const leaveAllocations = pgTable(
  'leave_allocations',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    employeeId: uuid('employee_id')
      .notNull()
      .references(() => employees.id, { onDelete: 'cascade' }),
    leaveTypeId: uuid('leave_type_id')
      .notNull()
      .references(() => leaveTypes.id, { onDelete: 'cascade' }),
    year: integer('year').notNull(),
    allocatedDays: numeric('allocated_days', { precision: 5, scale: 2 }).notNull(),
    usedDays: numeric('used_days', { precision: 5, scale: 2 }).notNull().default('0.00'),
    balanceDays: numeric('balance_days', { precision: 5, scale: 2 }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('idx_leave_alloc_unique').on(table.employeeId, table.leaveTypeId, table.year),
  ]
);

export const leaveRequests = pgTable(
  'leave_requests',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    employeeId: uuid('employee_id')
      .notNull()
      .references(() => employees.id, { onDelete: 'cascade' }),
    leaveTypeId: uuid('leave_type_id')
      .notNull()
      .references(() => leaveTypes.id),
    customType: text('custom_type'),
    startDate: date('start_date').notNull(),
    endDate: date('end_date').notNull(),
    isHalfDay: boolean('is_half_day').notNull().default(false),
    halfDaySession: text('half_day_session'), // first_half | second_half
    totalDays: numeric('total_days', { precision: 5, scale: 2 }).notNull(),
    reason: text('reason').notNull(),
    status: text('status').notNull().default('pending'), // pending | approved | rejected | cancelled
    approvedBy: uuid('approved_by').references(() => users.id),
    approvedAt: timestamp('approved_at', { withTimezone: true }),
    rejectionReason: text('rejection_reason'),
    retentionUntil: date('retention_until'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_leave_emp').on(table.employeeId),
    index('idx_leave_dates').on(table.startDate, table.endDate),
    index('idx_leave_status').on(table.status),
  ]
);

// ==============================================================================
// 6. PAYROLL MANAGEMENT & SALARY STRUCTURES
// ==============================================================================

export const salaryStructures = pgTable('salary_structures', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  effectiveFrom: date('effective_from').notNull(),
  effectiveTo: date('effective_to'),
  basicPay: numeric('basic_pay', { precision: 12, scale: 2 }).notNull(),
  payBasis: text('pay_basis').notNull().default('monthly'), // monthly | daily
  dearnessAllowance: numeric('dearness_allowance', { precision: 12, scale: 2 }).notNull().default('0.00'),
  houseRentAllowance: numeric('house_rent_allowance', { precision: 12, scale: 2 }).notNull().default('0.00'),
  conveyanceAllowance: numeric('conveyance_allowance', { precision: 12, scale: 2 }).notNull().default('0.00'),
  specialAllowance: numeric('special_allowance', { precision: 12, scale: 2 }).notNull().default('0.00'),
  overtimeRatePerHour: numeric('overtime_rate_per_hour', { precision: 12, scale: 2 }).notNull().default('0.00'),
  providentFundEmployeePercent: numeric('provident_fund_employee_percent', { precision: 5, scale: 2 }).notNull().default('12.00'),
  providentFundEmployerPercent: numeric('provident_fund_employer_percent', { precision: 5, scale: 2 }).notNull().default('12.00'),
  esiEmployeePercent: numeric('esi_employee_percent', { precision: 5, scale: 2 }).notNull().default('0.75'),
  esiEmployerPercent: numeric('esi_employer_percent', { precision: 5, scale: 2 }).notNull().default('3.25'),
  professionalTaxMonthly: numeric('professional_tax_monthly', { precision: 10, scale: 2 }).notNull().default('0.00'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const payrollPeriods = pgTable(
  'payroll_periods',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    periodMonth: integer('period_month').notNull(), // 1 - 12
    periodYear: integer('period_year').notNull(), // e.g. 2026
    startDate: date('start_date').notNull(),
    endDate: date('end_date').notNull(),
    totalCalendarDays: integer('total_calendar_days').notNull(),
    workingDays: integer('working_days').notNull(),
    status: text('status').notNull().default('draft'), // draft | calculated | reviewed | approved | paid | closed
    grossTotal: numeric('gross_total', { precision: 14, scale: 2 }).notNull().default('0.00'),
    deductionsTotal: numeric('deductions_total', { precision: 14, scale: 2 }).notNull().default('0.00'),
    netPayableTotal: numeric('net_payable_total', { precision: 14, scale: 2 }).notNull().default('0.00'),
    paidTotal: numeric('paid_total', { precision: 14, scale: 2 }).notNull().default('0.00'),
    outstandingTotal: numeric('outstanding_total', { precision: 14, scale: 2 }).notNull().default('0.00'),
    calculatedBy: uuid('calculated_by').references(() => users.id),
    calculatedAt: timestamp('calculated_at', { withTimezone: true }),
    reviewedBy: uuid('reviewed_by').references(() => users.id),
    reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
    approvedBy: uuid('approved_by').references(() => users.id),
    approvedAt: timestamp('approved_at', { withTimezone: true }),
    closedBy: uuid('closed_by').references(() => users.id),
    closedAt: timestamp('closed_at', { withTimezone: true }),
    retentionUntil: date('retention_until'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('idx_payroll_period_unique').on(table.periodMonth, table.periodYear),
    index('idx_payroll_period_status').on(table.status),
  ]
);

export const payslips = pgTable(
  'payslips',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    payrollPeriodId: uuid('payroll_period_id')
      .notNull()
      .references(() => payrollPeriods.id, { onDelete: 'cascade' }),
    employeeId: uuid('employee_id')
      .notNull()
      .references(() => employees.id, { onDelete: 'cascade' }),
    salaryStructureId: uuid('salary_structure_id')
      .notNull()
      .references(() => salaryStructures.id),
    daysPresent: numeric('days_present', { precision: 5, scale: 2 }).notNull().default('0.00'),
    paidLeaveDays: numeric('paid_leave_days', { precision: 5, scale: 2 }).notNull().default('0.00'),
    paidHolidays: numeric('paid_holidays', { precision: 5, scale: 2 }).notNull().default('0.00'),
    unpaidLeaveDays: numeric('unpaid_leave_days', { precision: 5, scale: 2 }).notNull().default('0.00'),
    payableDays: numeric('payable_days', { precision: 5, scale: 2 }).notNull().default('0.00'),
    overtimeHours: numeric('overtime_hours', { precision: 6, scale: 2 }).notNull().default('0.00'),
    basicEarned: numeric('basic_earned', { precision: 12, scale: 2 }).notNull(),
    daEarned: numeric('da_earned', { precision: 12, scale: 2 }).notNull().default('0.00'),
    hraEarned: numeric('hra_earned', { precision: 12, scale: 2 }).notNull().default('0.00'),
    conveyanceEarned: numeric('conveyance_earned', { precision: 12, scale: 2 }).notNull().default('0.00'),
    specialAllowanceEarned: numeric('special_allowance_earned', { precision: 12, scale: 2 }).notNull().default('0.00'),
    overtimeEarned: numeric('overtime_earned', { precision: 12, scale: 2 }).notNull().default('0.00'),
    otherAllowances: numeric('other_allowances', { precision: 12, scale: 2 }).notNull().default('0.00'),
    grossEarnings: numeric('gross_earnings', { precision: 14, scale: 2 }).notNull(),
    pfEmployee: numeric('pf_employee', { precision: 12, scale: 2 }).notNull().default('0.00'),
    pfEmployer: numeric('pf_employer', { precision: 12, scale: 2 }).notNull().default('0.00'),
    esiEmployee: numeric('esi_employee', { precision: 12, scale: 2 }).notNull().default('0.00'),
    esiEmployer: numeric('esi_employer', { precision: 12, scale: 2 }).notNull().default('0.00'),
    professionalTax: numeric('professional_tax', { precision: 12, scale: 2 }).notNull().default('0.00'),
    incomeTaxTds: numeric('income_tax_tds', { precision: 12, scale: 2 }).notNull().default('0.00'),
    advanceRecovery: numeric('advance_recovery', { precision: 12, scale: 2 }).notNull().default('0.00'),
    otherDeductions: numeric('other_deductions', { precision: 12, scale: 2 }).notNull().default('0.00'),
    totalDeductions: numeric('total_deductions', { precision: 14, scale: 2 }).notNull(),
    netPayable: numeric('net_payable', { precision: 14, scale: 2 }).notNull(),
    amountPaid: numeric('amount_paid', { precision: 14, scale: 2 }).notNull().default('0.00'),
    salaryOutstanding: numeric('salary_outstanding', { precision: 14, scale: 2 }).notNull(),
    paymentStatus: text('payment_status').notNull().default('unpaid'), // unpaid | partially_paid | paid
    frozenCalculationData: text('frozen_calculation_data'), // JSON snapshot for historical reproduction
    retentionUntil: date('retention_until'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('idx_payslips_unique_period_emp').on(table.payrollPeriodId, table.employeeId),
    index('idx_payslips_emp').on(table.employeeId),
    index('idx_payslips_pay_status').on(table.paymentStatus),
    check('payslips_nonnegative_payment_check', sql`${table.amountPaid} >= 0 AND ${table.salaryOutstanding} >= 0 AND ${table.advanceRecovery} >= 0`),
    check('payslips_paid_not_above_net_check', sql`${table.amountPaid} <= ${table.netPayable}`),
  ]
);

export const salaryPayments = pgTable(
  'salary_payments',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    payslipId: uuid('payslip_id')
      .notNull()
      .references(() => payslips.id, { onDelete: 'cascade' }),
    paymentDate: date('payment_date').notNull(),
    paymentMode: text('payment_mode').notNull(), // bank_transfer | neft_rtgs | cheque | cash
    referenceNumber: text('reference_number').notNull(),
    amountPaid: numeric('amount_paid', { precision: 14, scale: 2 }).notNull(),
    paidBy: uuid('paid_by')
      .notNull()
      .references(() => users.id),
    notes: text('notes'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_sal_pay_slip').on(table.payslipId),
    index('idx_sal_pay_date').on(table.paymentDate),
    uniqueIndex('idx_salary_payment_reference_unique').on(table.payslipId, table.referenceNumber),
    check('salary_payments_positive_check', sql`${table.amountPaid} > 0`),
  ]
);

export const employeeAdvances = pgTable(
  'employee_advances',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    employeeId: uuid('employee_id')
      .notNull()
      .references(() => employees.id, { onDelete: 'cascade' }),
    advanceDate: date('advance_date').notNull(),
    frequency: text('frequency').notNull(), // daily | weekly | one_time
    amount: numeric('amount', { precision: 14, scale: 2 }).notNull(),
    recoveredAmount: numeric('recovered_amount', { precision: 14, scale: 2 }).notNull().default('0.00'),
    status: text('status').notNull().default('outstanding'), // outstanding | partially_recovered | recovered | cancelled
    notes: text('notes'),
    createdBy: uuid('created_by').notNull().references(() => users.id),
    updatedBy: uuid('updated_by').notNull().references(() => users.id),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_advances_employee').on(table.employeeId),
    index('idx_advances_date').on(table.advanceDate),
    index('idx_advances_status').on(table.status),
    check('employee_advances_amount_check', sql`${table.amount} > 0 AND ${table.recoveredAmount} >= 0 AND ${table.recoveredAmount} <= ${table.amount}`),
    check('employee_advances_frequency_check', sql`${table.frequency} IN ('daily', 'weekly', 'one_time')`),
    check('employee_advances_status_check', sql`${table.status} IN ('outstanding', 'partially_recovered', 'recovered', 'cancelled')`),
  ]
);

export const advanceRecoveries = pgTable(
  'advance_recoveries',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    advanceId: uuid('advance_id')
      .notNull()
      .references(() => employeeAdvances.id, { onDelete: 'cascade' }),
    payslipId: uuid('payslip_id')
      .notNull()
      .references(() => payslips.id, { onDelete: 'cascade' }),
    amount: numeric('amount', { precision: 14, scale: 2 }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('idx_advance_recovery_unique').on(table.advanceId, table.payslipId),
    index('idx_advance_recovery_payslip').on(table.payslipId),
    check('advance_recoveries_positive_check', sql`${table.amount} > 0`),
  ]
);

// ==============================================================================
// 7. CUSTOMERS & PROJECTS
// ==============================================================================

export const customers = pgTable(
  'customers',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    portalUserId: uuid('portal_user_id').unique().references(() => users.id, { onDelete: 'set null' }),
    customerCode: text('customer_code').unique().notNull(),
    businessName: text('business_name').notNull(),
    contactPerson: text('contact_person').notNull(),
    email: text('email'),
    phone: text('phone').notNull(),
    gstin: text('gstin'),
    billingAddress: text('billing_address').notNull(),
    siteAddress: text('site_address'),
    status: text('status').notNull().default('active'), // active | inactive
    notes: text('notes'),
    retentionUntil: date('retention_until'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_cust_code').on(table.customerCode),
    index('idx_cust_name').on(table.businessName),
  ]
);

export const projects = pgTable(
  'projects',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    projectCode: text('project_code').unique().notNull(),
    name: text('name').notNull(),
    customerId: uuid('customer_id')
      .notNull()
      .references(() => customers.id),
    description: text('description'),
    siteLocation: text('site_location').notNull(),
    projectManagerId: uuid('project_manager_id').references(() => users.id),
    startDate: date('start_date').notNull(),
    expectedCompletionDate: date('expected_completion_date').notNull(),
    actualCompletionDate: date('actual_completion_date'),
    status: text('status').notNull().default('in_progress'), // planning | in_progress | on_hold | completed | cancelled
    progressPercent: numeric('progress_percent', { precision: 5, scale: 2 }).notNull().default('0.00'),
    approvedBudget: numeric('approved_budget', { precision: 16, scale: 2 }).notNull().default('0.00'),
    contractValue: numeric('contract_value', { precision: 16, scale: 2 }).notNull().default('0.00'),
    estimatedRemainingCost: numeric('estimated_remaining_cost', { precision: 16, scale: 2 }).notNull().default('0.00'),
    isLabourCostAllocated: boolean('is_labour_cost_allocated').notNull().default(false),
    retentionUntil: date('retention_until'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_proj_code').on(table.projectCode),
    index('idx_proj_cust').on(table.customerId),
    index('idx_proj_status').on(table.status),
  ]
);

export const projectStaffAssignments = pgTable('project_staff_assignments', {
  id: uuid('id').primaryKey().defaultRandom(),
  projectId: uuid('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  role: text('role').notNull(),
  userId: uuid('user_id').references(() => users.id),
  employeeId: uuid('employee_id').references(() => employees.id),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, table => [
  check('project_staff_role_check', sql`${table.role} IN ('supervisor', 'safety_officer')`),
  check('project_staff_target_check', sql`(${table.role} = 'supervisor' AND ${table.userId} IS NOT NULL AND ${table.employeeId} IS NULL) OR (${table.role} = 'safety_officer' AND ${table.employeeId} IS NOT NULL AND ${table.userId} IS NULL)`),
  uniqueIndex('project_staff_user_unique').on(table.projectId, table.role, table.userId),
  uniqueIndex('project_staff_employee_unique').on(table.projectId, table.role, table.employeeId),
  index('project_staff_project_idx').on(table.projectId),
]);

export const projectBudgetRevisions = pgTable('project_budget_revisions', {
  id: uuid('id').primaryKey().defaultRandom(),
  projectId: uuid('project_id')
    .notNull()
    .references(() => projects.id, { onDelete: 'cascade' }),
  revisionNumber: integer('revision_number').notNull(),
  previousBudget: numeric('previous_budget', { precision: 16, scale: 2 }).notNull(),
  revisedBudget: numeric('revised_budget', { precision: 16, scale: 2 }).notNull(),
  revisionReason: text('revision_reason').notNull(),
  approvedBy: uuid('approved_by')
    .notNull()
    .references(() => users.id),
  approvedAt: timestamp('approved_at', { withTimezone: true }).notNull().defaultNow(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const projectProgressUpdates = pgTable(
  'project_progress_updates',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    updateDate: date('update_date').notNull(),
    progressPercent: numeric('progress_percent', { precision: 5, scale: 2 }).notNull(),
    summary: text('summary').notNull(),
    milestone: text('milestone'),
    createdBy: uuid('created_by').notNull().references(() => users.id),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_progress_project').on(table.projectId),
    index('idx_progress_date').on(table.updateDate),
    check('project_progress_percent_check', sql`${table.progressPercent} >= 0 AND ${table.progressPercent} <= 100`),
  ]
);

export const dailyProgressReports = pgTable('daily_progress_reports', {
  id: uuid('id').primaryKey().defaultRandom(),
  projectId: uuid('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  reportDate: date('report_date').notNull(),
  status: text('status').notNull().default('draft'),
  workItems: text('work_items').notNull().default('[]'),
  manpower: text('manpower').notNull().default('[]'),
  equipment: text('equipment').notNull().default('[]'),
  materials: text('materials').notNull().default('[]'),
  dieselLitres: numeric('diesel_litres', { precision: 10, scale: 2 }).notNull().default('0'),
  delays: text('delays').notNull().default(''),
  safetyNotes: text('safety_notes').notNull().default(''),
  nextWork: text('next_work').notNull().default(''),
  photos: text('photos').notNull().default('[]'),
  submittedBy: uuid('submitted_by').notNull().references(() => users.id),
  submittedAt: timestamp('submitted_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, table => [
  uniqueIndex('idx_daily_report_project_date').on(table.projectId, table.reportDate),
  index('idx_daily_report_date').on(table.reportDate),
  check('daily_report_status_check', sql`${table.status} IN ('draft', 'submitted')`),
]);

export const projectTasks = pgTable('project_tasks', {
  id: uuid('id').primaryKey().defaultRandom(),
  projectId: uuid('project_id').notNull().references(() => projects.id),
  employeeId: uuid('employee_id').notNull().references(() => employees.id),
  title: text('title').notNull(),
  description: text('description').notNull().default(''),
  plannedDate: date('planned_date').notNull(),
  status: text('status').notNull().default('planned'),
  completionNote: text('completion_note').notNull().default(''),
  photoKey: text('photo_key'),
  completedAt: timestamp('completed_at', { withTimezone: true }),
  createdBy: uuid('created_by').notNull().references(() => users.id),
  updatedBy: uuid('updated_by').notNull().references(() => users.id),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, table => [
  index('idx_project_tasks_project_date').on(table.projectId, table.plannedDate),
  index('idx_project_tasks_employee_date').on(table.employeeId, table.plannedDate),
  check('project_tasks_status_check', sql`${table.status} IN ('planned', 'in_progress', 'done')`),
]);

export const projectExpenses = pgTable(
  'project_expenses',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    expenseDate: date('expense_date').notNull(),
    category: text('category').notNull(), // raw_materials_steel | consumables_welding | subcontractor | equipment_rental | transport_freight | utilities_power | other
    vendorName: text('vendor_name').notNull(),
    invoiceReference: text('invoice_reference'),
    description: text('description').notNull(),
    taxableAmount: numeric('taxable_amount', { precision: 14, scale: 2 }).notNull(),
    taxAmount: numeric('tax_amount', { precision: 14, scale: 2 }).notNull().default('0.00'),
    totalAmount: numeric('total_amount', { precision: 14, scale: 2 }).notNull(),
    status: text('status').notNull().default('approved'), // pending_approval | approved | rejected
    approvedBy: uuid('approved_by').references(() => users.id),
    approvedAt: timestamp('approved_at', { withTimezone: true }),
    receiptStorageKey: text('receipt_storage_key'),
    retentionUntil: date('retention_until'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_proj_exp_proj').on(table.projectId),
    index('idx_proj_exp_status').on(table.status),
    index('idx_proj_exp_date').on(table.expenseDate),
  ]
);

// Workshop stock is an append-only movement ledger. Quantities are positive;
// the movement kind determines whether they increase or decrease stock.
export const workshopBills = pgTable('workshop_bills', {
  id: uuid('id').primaryKey().defaultRandom(), billMonth: date('bill_month').notNull().unique(),
  amount: numeric('amount', { precision: 14, scale: 2 }).notNull(),
  status: text('status').notNull().default('unpaid'), paymentDate: date('payment_date'),
  notes: text('notes'), createdBy: uuid('created_by').notNull().references(() => users.id),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, table => [check('workshop_bills_amount_check', sql`${table.amount} > 0`)]);

export const workshopMovements = pgTable('workshop_movements', {
  id: uuid('id').primaryKey().defaultRandom(), kind: text('kind').notNull(),
  material: text('material').notNull(), materialType: text('material_type'),
  quantity: numeric('quantity', { precision: 16, scale: 3 }).notNull(), unit: text('unit').notNull(),
  entryDate: date('entry_date').notNull(), supplier: text('supplier'), invoiceNumber: text('invoice_number'),
  amount: numeric('amount', { precision: 14, scale: 2 }), batchReference: text('batch_reference'),
  projectId: uuid('project_id').references(() => projects.id), notes: text('notes'),
  createdBy: uuid('created_by').notNull().references(() => users.id),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, table => [index('idx_workshop_movement_material').on(table.material, table.unit),
  check('workshop_movement_kind_check', sql`${table.kind} IN ('inward','outward','consumption','production','dispatch')`),
  check('workshop_movement_quantity_check', sql`${table.quantity} > 0`)]);

export const projectConsumables = pgTable('project_consumables', {
  id: uuid('id').primaryKey().defaultRandom(), projectId: uuid('project_id').notNull().references(() => projects.id),
  category: text('category').notNull(), material: text('material').notNull(), specification: text('specification'),
  quantity: numeric('quantity', { precision: 16, scale: 3 }).notNull(), unit: text('unit').notNull(),
  entryDate: date('entry_date').notNull(), amount: numeric('amount', { precision: 14, scale: 2 }).notNull(),
  notes: text('notes'), expenseId: uuid('expense_id').notNull().unique().references(() => projectExpenses.id),
  createdBy: uuid('created_by').notNull().references(() => users.id),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, table => [index('idx_consumables_project_date').on(table.projectId, table.entryDate),
  check('project_consumables_quantity_check', sql`${table.quantity} > 0 AND ${table.amount} >= 0`)]);

export const projectTransportation = pgTable('project_transportation', {
  id: uuid('id').primaryKey().defaultRandom(), projectId: uuid('project_id').notNull().references(() => projects.id),
  invoiceNumber: text('invoice_number').notNull(), invoiceDate: date('invoice_date').notNull(),
  transportDate: date('transport_date').notNull(), amount: numeric('amount', { precision: 14, scale: 2 }).notNull(),
  transporter: text('transporter').notNull(), vehicleNumber: text('vehicle_number').notNull(),
  invoiceStorageKey: text('invoice_storage_key'), invoiceFileName: text('invoice_file_name'),
  notes: text('notes'), expenseId: uuid('expense_id').notNull().unique().references(() => projectExpenses.id),
  createdBy: uuid('created_by').notNull().references(() => users.id),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, table => [index('idx_transport_project_date').on(table.projectId, table.transportDate),
  check('project_transport_amount_check', sql`${table.amount} > 0`)]);

export const projectCommitments = pgTable(
  'project_commitments',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    commitmentDate: date('commitment_date').notNull(),
    poReference: text('po_reference').notNull(),
    vendorName: text('vendor_name').notNull(),
    description: text('description').notNull(),
    committedAmount: numeric('committed_amount', { precision: 14, scale: 2 }).notNull(),
    status: text('status').notNull().default('active'), // active | converted_to_incurred | cancelled
    convertedExpenseId: uuid('converted_expense_id').references(() => projectExpenses.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_commitments_proj').on(table.projectId),
    index('idx_commitments_status').on(table.status),
  ]
);

export const projectLabourAllocations = pgTable(
  'project_labour_allocations',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    employeeId: uuid('employee_id')
      .notNull()
      .references(() => employees.id, { onDelete: 'cascade' }),
    allocationDate: date('allocation_date').notNull(),
    hoursWorked: numeric('hours_worked', { precision: 6, scale: 2 }).notNull(),
    hourlyCostRate: numeric('hourly_cost_rate', { precision: 10, scale: 2 }).notNull(),
    totalLabourCost: numeric('total_labour_cost', { precision: 12, scale: 2 }).notNull(),
    notes: text('notes'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_labour_proj').on(table.projectId),
    index('idx_labour_emp').on(table.employeeId),
  ]
);

export const invoices = pgTable(
  'invoices',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    invoiceNumber: text('invoice_number').unique().notNull(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id),
    customerId: uuid('customer_id')
      .notNull()
      .references(() => customers.id),
    invoiceDate: date('invoice_date').notNull(),
    dueDate: date('due_date').notNull(),
    taxableValue: numeric('taxable_value', { precision: 16, scale: 2 }).notNull(),
    taxAmount: numeric('tax_amount', { precision: 16, scale: 2 }).notNull().default('0.00'),
    grossAmount: numeric('gross_amount', { precision: 16, scale: 2 }).notNull(),
    status: text('status').notNull().default('draft'), // draft | sent | partially_paid | paid | cancelled | overdue
    notes: text('notes'),
    retentionUntil: date('retention_until'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_inv_num').on(table.invoiceNumber),
    index('idx_inv_proj').on(table.projectId),
    index('idx_inv_cust').on(table.customerId),
    index('idx_inv_status').on(table.status),
  ]
);

// Company-wide monthly billing register. Entries are grouped by invoice date,
// regardless of customer or project; payments remain separate audit records.
export const monthlyInvoices = pgTable('monthly_invoices', {
  id: uuid('id').primaryKey().defaultRandom(),
  invoiceNumber: text('invoice_number').notNull().unique(),
  invoiceDate: date('invoice_date').notNull(),
  company: text('company').notNull(),
  description: text('description').notNull(),
  basicAmount: numeric('basic_amount', { precision: 16, scale: 2 }).notNull(),
  gstPercent: numeric('gst_percent', { precision: 6, scale: 2 }).notNull(),
  gstAmount: numeric('gst_amount', { precision: 16, scale: 2 }).notNull(),
  totalAmount: numeric('total_amount', { precision: 16, scale: 2 }).notNull(),
  invoiceStorageKey: text('invoice_storage_key'),
  invoiceFileName: text('invoice_file_name'),
  createdBy: uuid('created_by').notNull().references(() => users.id),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, table => [index('idx_monthly_invoices_date').on(table.invoiceDate), index('idx_monthly_invoices_company').on(table.company)]);

export const monthlyInvoicePayments = pgTable('monthly_invoice_payments', {
  id: uuid('id').primaryKey().defaultRandom(),
  invoiceId: uuid('invoice_id').notNull().references(() => monthlyInvoices.id, { onDelete: 'restrict' }),
  receivedDate: date('received_date').notNull(),
  amount: numeric('amount', { precision: 16, scale: 2 }).notNull(),
  receiptStorageKey: text('receipt_storage_key'),
  receiptFileName: text('receipt_file_name'),
  note: text('note'),
  createdBy: uuid('created_by').notNull().references(() => users.id),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, table => [index('idx_monthly_invoice_payments_invoice').on(table.invoiceId)]);

// Customer purchase orders received by Daksina. The original value is kept
// separately from append-only additional orders so revisions remain visible.
export const customerPurchaseOrders = pgTable('customer_purchase_orders', {
  id: uuid('id').primaryKey().defaultRandom(),
  poNumber: text('po_number').notNull(),
  poDate: date('po_date').notNull(),
  customerId: uuid('customer_id').notNull().references(() => customers.id),
  projectId: uuid('project_id').notNull().references(() => projects.id),
  siteLocation: text('site_location').notNull(),
  workDescription: text('work_description').notNull(),
  basicValue: numeric('basic_value', { precision: 16, scale: 2 }).notNull(),
  gstPercent: numeric('gst_percent', { precision: 6, scale: 2 }).notNull(),
  status: text('status').notNull().default('active'),
  documentKey: text('document_key'),
  documentFileName: text('document_file_name'),
  createdBy: uuid('created_by').notNull().references(() => users.id),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, table => [uniqueIndex('uq_customer_purchase_order').on(table.customerId, table.poNumber), index('idx_customer_po_date').on(table.poDate), index('idx_customer_po_project').on(table.projectId)]);

export const customerPoAdditions = pgTable('customer_po_additions', {
  id: uuid('id').primaryKey().defaultRandom(),
  poId: uuid('po_id').notNull().references(() => customerPurchaseOrders.id, { onDelete: 'restrict' }),
  additionDate: date('addition_date').notNull(),
  amount: numeric('amount', { precision: 16, scale: 2 }).notNull(),
  reference: text('reference').notNull(),
  note: text('note'),
  documentKey: text('document_key'),
  documentFileName: text('document_file_name'),
  createdBy: uuid('created_by').notNull().references(() => users.id),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, table => [index('idx_customer_po_additions_po').on(table.poId)]);

export const customerReceipts = pgTable(
  'customer_receipts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    receiptNumber: text('receipt_number').unique().notNull(),
    customerId: uuid('customer_id')
      .notNull()
      .references(() => customers.id),
    receiptDate: date('receipt_date').notNull(),
    paymentMode: text('payment_mode').notNull(), // bank_transfer | neft_rtgs | cheque | cash
    referenceNumber: text('reference_number').notNull(),
    amountReceived: numeric('amount_received', { precision: 16, scale: 2 }).notNull(),
    status: text('status').notNull().default('confirmed'), // confirmed | reversed
    notes: text('notes'),
    retentionUntil: date('retention_until'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_rec_num').on(table.receiptNumber),
    index('idx_rec_cust').on(table.customerId),
  ]
);

export const invoiceAllocations = pgTable(
  'invoice_allocations',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    invoiceId: uuid('invoice_id')
      .notNull()
      .references(() => invoices.id, { onDelete: 'cascade' }),
    receiptId: uuid('receipt_id')
      .notNull()
      .references(() => customerReceipts.id, { onDelete: 'cascade' }),
    allocatedAmount: numeric('allocated_amount', { precision: 16, scale: 2 }).notNull(),
    allocatedAt: timestamp('allocated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_inv_alloc_invoice').on(table.invoiceId),
    index('idx_inv_alloc_receipt').on(table.receiptId),
  ]
);

// ==============================================================================
// 8. AUDIT LOGS & FIVE-YEAR DATA RETENTION
// ==============================================================================

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    actorId: uuid('actor_id').references(() => users.id, { onDelete: 'set null' }),
    actorName: text('actor_name').notNull(),
    action: text('action').notNull(), // ATTENDANCE_REVIEW | PAYROLL_APPROVE | BUDGET_REVISE | LEAVE_APPROVE | etc.
    entityType: text('entity_type').notNull(), // attendance | payroll | project | employee | invoice | etc.
    entityId: text('entity_id').notNull(),
    oldValues: text('old_values'), // JSON snapshot
    newValues: text('new_values'), // JSON snapshot
    reason: text('reason').notNull(),
    ipAddress: text('ip_address'),
    retentionUntil: date('retention_until'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_audit_actor').on(table.actorId),
    index('idx_audit_entity').on(table.entityType, table.entityId),
    index('idx_audit_created').on(table.createdAt),
  ]
);

export const retentionPolicies = pgTable('retention_policies', {
  id: uuid('id').primaryKey().defaultRandom(),
  recordType: text('record_type').unique().notNull(), // employee_records | attendance_photo | leave_records | payroll_payslips | financial_invoices | audit_logs
  retentionYears: integer('retention_years').notNull().default(5),
  description: text('description').notNull(),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const homepageTheme = pgTable('homepage_theme', {
  id: integer('id').primaryKey().default(1),
  background: text('background').notNull().default('#ffffff'),
  accent: text('accent').notNull().default('#bc2229'),
  mode: text('mode').notNull().default('light'),
  updatedBy: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// ==============================================================================
// 9. RELATIONS
// ==============================================================================

export const usersRelations = relations(users, ({ one, many }) => ({
  employee: one(employees, {
    fields: [users.id],
    references: [employees.userId],
  }),
  sessions: many(sessions),
  auditLogs: many(auditLogs),
}));

export const employeesRelations = relations(employees, ({ one, many }) => ({
  user: one(users, {
    fields: [employees.userId],
    references: [users.id],
  }),
  salaryStructure: one(salaryStructures, {
    fields: [employees.salaryStructureId],
    references: [salaryStructures.id],
  }),
  documents: many(employeeDocuments),
  attendanceRecords: many(attendanceRecords),
  leaveAllocations: many(leaveAllocations),
  leaveRequests: many(leaveRequests),
  payslips: many(payslips),
}));

export const projectsRelations = relations(projects, ({ one, many }) => ({
  customer: one(customers, {
    fields: [projects.customerId],
    references: [customers.id],
  }),
  budgetRevisions: many(projectBudgetRevisions),
  expenses: many(projectExpenses),
  commitments: many(projectCommitments),
  labourAllocations: many(projectLabourAllocations),
  invoices: many(invoices),
}));

export const customersRelations = relations(customers, ({ many }) => ({
  projects: many(projects),
  invoices: many(invoices),
  receipts: many(customerReceipts),
}));

export const payrollPeriodsRelations = relations(payrollPeriods, ({ many }) => ({
  payslips: many(payslips),
}));

export const payslipsRelations = relations(payslips, ({ one, many }) => ({
  period: one(payrollPeriods, {
    fields: [payslips.payrollPeriodId],
    references: [payrollPeriods.id],
  }),
  employee: one(employees, {
    fields: [payslips.employeeId],
    references: [employees.id],
  }),
  salaryStructure: one(salaryStructures, {
    fields: [payslips.salaryStructureId],
    references: [salaryStructures.id],
  }),
  payments: many(salaryPayments),
}));

export const invoicesRelations = relations(invoices, ({ one, many }) => ({
  project: one(projects, {
    fields: [invoices.projectId],
    references: [projects.id],
  }),
  customer: one(customers, {
    fields: [invoices.customerId],
    references: [customers.id],
  }),
  allocations: many(invoiceAllocations),
}));
