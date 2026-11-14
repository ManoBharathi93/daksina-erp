CREATE TABLE "attendance_records" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"employee_id" uuid NOT NULL,
	"shift_id" uuid,
	"attendance_date" date NOT NULL,
	"check_type" text DEFAULT 'in' NOT NULL,
	"server_received_at" timestamp with time zone NOT NULL,
	"exif_capture_time" timestamp with time zone,
	"capture_timezone_status" text DEFAULT 'none' NOT NULL,
	"timestamp_difference_seconds" integer,
	"photo_storage_key" text NOT NULL,
	"photo_sha256" text NOT NULL,
	"metadata_status" text DEFAULT 'missing' NOT NULL,
	"review_status" text DEFAULT 'approved' NOT NULL,
	"flag_reason" text,
	"reviewed_by" uuid,
	"reviewed_at" timestamp with time zone,
	"review_notes" text,
	"is_corrected" boolean DEFAULT false NOT NULL,
	"corrected_by" uuid,
	"correction_reason" text,
	"retention_until" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "audit_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"actor_id" uuid,
	"actor_name" text NOT NULL,
	"action" text NOT NULL,
	"entity_type" text NOT NULL,
	"entity_id" text NOT NULL,
	"old_values" text,
	"new_values" text,
	"reason" text NOT NULL,
	"ip_address" text,
	"retention_until" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "customer_receipts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"receipt_number" text NOT NULL,
	"customer_id" uuid NOT NULL,
	"receipt_date" date NOT NULL,
	"payment_mode" text NOT NULL,
	"reference_number" text NOT NULL,
	"amount_received" numeric(16, 2) NOT NULL,
	"status" text DEFAULT 'confirmed' NOT NULL,
	"notes" text,
	"retention_until" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "customer_receipts_receipt_number_unique" UNIQUE("receipt_number")
);
--> statement-breakpoint
CREATE TABLE "customers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"customer_code" text NOT NULL,
	"business_name" text NOT NULL,
	"contact_person" text NOT NULL,
	"email" text,
	"phone" text NOT NULL,
	"gstin" text,
	"billing_address" text NOT NULL,
	"site_address" text,
	"status" text DEFAULT 'active' NOT NULL,
	"notes" text,
	"retention_until" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "customers_customer_code_unique" UNIQUE("customer_code")
);
--> statement-breakpoint
CREATE TABLE "employee_documents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"employee_id" uuid NOT NULL,
	"category" text NOT NULL,
	"document_name" text NOT NULL,
	"storage_key" text NOT NULL,
	"file_name" text NOT NULL,
	"file_size" integer NOT NULL,
	"mime_type" text NOT NULL,
	"sha256_hash" text NOT NULL,
	"uploaded_by" uuid NOT NULL,
	"document_date" date NOT NULL,
	"expiry_date" date,
	"notes" text,
	"version" integer DEFAULT 1 NOT NULL,
	"previous_version_id" uuid,
	"retention_until" date,
	"legal_hold" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "employee_documents_storage_key_unique" UNIQUE("storage_key")
);
--> statement-breakpoint
CREATE TABLE "employees" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid,
	"employee_code" text NOT NULL,
	"first_name" text NOT NULL,
	"last_name" text NOT NULL,
	"email" text,
	"phone" text NOT NULL,
	"emergency_contact" text,
	"date_of_birth" date,
	"gender" text,
	"joining_date" date NOT NULL,
	"employment_type" text NOT NULL,
	"designation" text NOT NULL,
	"department" text NOT NULL,
	"assigned_site" text DEFAULT 'Main Plant - Chennai' NOT NULL,
	"assigned_project_id" uuid,
	"reporting_manager_id" uuid,
	"work_shift" text DEFAULT 'general' NOT NULL,
	"employment_status" text DEFAULT 'active' NOT NULL,
	"offboarding_date" date,
	"salary_structure_id" uuid,
	"bank_account_number" text,
	"bank_ifsc" text,
	"bank_name" text,
	"pan_number" text,
	"uan_number" text,
	"esi_number" text,
	"retention_until" date,
	"legal_hold" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "employees_employee_code_unique" UNIQUE("employee_code")
);
--> statement-breakpoint
CREATE TABLE "invoice_allocations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"invoice_id" uuid NOT NULL,
	"receipt_id" uuid NOT NULL,
	"allocated_amount" numeric(16, 2) NOT NULL,
	"allocated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "invoices" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"invoice_number" text NOT NULL,
	"project_id" uuid NOT NULL,
	"customer_id" uuid NOT NULL,
	"invoice_date" date NOT NULL,
	"due_date" date NOT NULL,
	"taxable_value" numeric(16, 2) NOT NULL,
	"tax_amount" numeric(16, 2) DEFAULT '0.00' NOT NULL,
	"gross_amount" numeric(16, 2) NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"notes" text,
	"retention_until" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "invoices_invoice_number_unique" UNIQUE("invoice_number")
);
--> statement-breakpoint
CREATE TABLE "leave_allocations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"employee_id" uuid NOT NULL,
	"leave_type_id" uuid NOT NULL,
	"year" integer NOT NULL,
	"allocated_days" numeric(5, 2) NOT NULL,
	"used_days" numeric(5, 2) DEFAULT '0.00' NOT NULL,
	"balance_days" numeric(5, 2) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "leave_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"employee_id" uuid NOT NULL,
	"leave_type_id" uuid NOT NULL,
	"start_date" date NOT NULL,
	"end_date" date NOT NULL,
	"is_half_day" boolean DEFAULT false NOT NULL,
	"half_day_session" text,
	"total_days" numeric(5, 2) NOT NULL,
	"reason" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"approved_by" uuid,
	"approved_at" timestamp with time zone,
	"rejection_reason" text,
	"retention_until" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "leave_types" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"annual_quota" numeric(5, 2) DEFAULT '0.00' NOT NULL,
	"is_paid" boolean DEFAULT true NOT NULL,
	"carry_forward_max" numeric(5, 2) DEFAULT '0.00' NOT NULL,
	"is_encashable" boolean DEFAULT false NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "leave_types_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "payroll_periods" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"period_month" integer NOT NULL,
	"period_year" integer NOT NULL,
	"start_date" date NOT NULL,
	"end_date" date NOT NULL,
	"total_calendar_days" integer NOT NULL,
	"working_days" integer NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"gross_total" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"deductions_total" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"net_payable_total" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"paid_total" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"outstanding_total" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"calculated_by" uuid,
	"calculated_at" timestamp with time zone,
	"reviewed_by" uuid,
	"reviewed_at" timestamp with time zone,
	"approved_by" uuid,
	"approved_at" timestamp with time zone,
	"closed_by" uuid,
	"closed_at" timestamp with time zone,
	"retention_until" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "payslips" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"payroll_period_id" uuid NOT NULL,
	"employee_id" uuid NOT NULL,
	"salary_structure_id" uuid NOT NULL,
	"days_present" numeric(5, 2) DEFAULT '0.00' NOT NULL,
	"paid_leave_days" numeric(5, 2) DEFAULT '0.00' NOT NULL,
	"paid_holidays" numeric(5, 2) DEFAULT '0.00' NOT NULL,
	"unpaid_leave_days" numeric(5, 2) DEFAULT '0.00' NOT NULL,
	"payable_days" numeric(5, 2) DEFAULT '0.00' NOT NULL,
	"overtime_hours" numeric(6, 2) DEFAULT '0.00' NOT NULL,
	"basic_earned" numeric(12, 2) NOT NULL,
	"da_earned" numeric(12, 2) DEFAULT '0.00' NOT NULL,
	"hra_earned" numeric(12, 2) DEFAULT '0.00' NOT NULL,
	"conveyance_earned" numeric(12, 2) DEFAULT '0.00' NOT NULL,
	"special_allowance_earned" numeric(12, 2) DEFAULT '0.00' NOT NULL,
	"overtime_earned" numeric(12, 2) DEFAULT '0.00' NOT NULL,
	"other_allowances" numeric(12, 2) DEFAULT '0.00' NOT NULL,
	"gross_earnings" numeric(14, 2) NOT NULL,
	"pf_employee" numeric(12, 2) DEFAULT '0.00' NOT NULL,
	"pf_employer" numeric(12, 2) DEFAULT '0.00' NOT NULL,
	"esi_employee" numeric(12, 2) DEFAULT '0.00' NOT NULL,
	"esi_employer" numeric(12, 2) DEFAULT '0.00' NOT NULL,
	"professional_tax" numeric(12, 2) DEFAULT '0.00' NOT NULL,
	"income_tax_tds" numeric(12, 2) DEFAULT '0.00' NOT NULL,
	"advance_recovery" numeric(12, 2) DEFAULT '0.00' NOT NULL,
	"other_deductions" numeric(12, 2) DEFAULT '0.00' NOT NULL,
	"total_deductions" numeric(14, 2) NOT NULL,
	"net_payable" numeric(14, 2) NOT NULL,
	"amount_paid" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"salary_outstanding" numeric(14, 2) NOT NULL,
	"payment_status" text DEFAULT 'unpaid' NOT NULL,
	"frozen_calculation_data" text,
	"retention_until" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "project_budget_revisions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"revision_number" integer NOT NULL,
	"previous_budget" numeric(16, 2) NOT NULL,
	"revised_budget" numeric(16, 2) NOT NULL,
	"revision_reason" text NOT NULL,
	"approved_by" uuid NOT NULL,
	"approved_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "project_commitments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"commitment_date" date NOT NULL,
	"po_reference" text NOT NULL,
	"vendor_name" text NOT NULL,
	"description" text NOT NULL,
	"committed_amount" numeric(14, 2) NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"converted_expense_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "project_expenses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"expense_date" date NOT NULL,
	"category" text NOT NULL,
	"vendor_name" text NOT NULL,
	"invoice_reference" text,
	"description" text NOT NULL,
	"taxable_amount" numeric(14, 2) NOT NULL,
	"tax_amount" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"total_amount" numeric(14, 2) NOT NULL,
	"status" text DEFAULT 'approved' NOT NULL,
	"approved_by" uuid,
	"approved_at" timestamp with time zone,
	"receipt_storage_key" text,
	"retention_until" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "project_labour_allocations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"employee_id" uuid NOT NULL,
	"allocation_date" date NOT NULL,
	"hours_worked" numeric(6, 2) NOT NULL,
	"hourly_cost_rate" numeric(10, 2) NOT NULL,
	"total_labour_cost" numeric(12, 2) NOT NULL,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "projects" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_code" text NOT NULL,
	"name" text NOT NULL,
	"customer_id" uuid NOT NULL,
	"description" text,
	"site_location" text NOT NULL,
	"project_manager_id" uuid,
	"start_date" date NOT NULL,
	"expected_completion_date" date NOT NULL,
	"actual_completion_date" date,
	"status" text DEFAULT 'in_progress' NOT NULL,
	"progress_percent" numeric(5, 2) DEFAULT '0.00' NOT NULL,
	"approved_budget" numeric(16, 2) DEFAULT '0.00' NOT NULL,
	"contract_value" numeric(16, 2) DEFAULT '0.00' NOT NULL,
	"estimated_remaining_cost" numeric(16, 2) DEFAULT '0.00' NOT NULL,
	"is_labour_cost_allocated" boolean DEFAULT false NOT NULL,
	"retention_until" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "projects_project_code_unique" UNIQUE("project_code")
);
--> statement-breakpoint
CREATE TABLE "retention_policies" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"record_type" text NOT NULL,
	"retention_years" integer DEFAULT 5 NOT NULL,
	"description" text NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "retention_policies_record_type_unique" UNIQUE("record_type")
);
--> statement-breakpoint
CREATE TABLE "salary_payments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"payslip_id" uuid NOT NULL,
	"payment_date" date NOT NULL,
	"payment_mode" text NOT NULL,
	"reference_number" text NOT NULL,
	"amount_paid" numeric(14, 2) NOT NULL,
	"paid_by" uuid NOT NULL,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "salary_structures" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"effective_from" date NOT NULL,
	"effective_to" date,
	"basic_pay" numeric(12, 2) NOT NULL,
	"dearness_allowance" numeric(12, 2) DEFAULT '0.00' NOT NULL,
	"house_rent_allowance" numeric(12, 2) DEFAULT '0.00' NOT NULL,
	"conveyance_allowance" numeric(12, 2) DEFAULT '0.00' NOT NULL,
	"special_allowance" numeric(12, 2) DEFAULT '0.00' NOT NULL,
	"overtime_rate_per_hour" numeric(12, 2) DEFAULT '0.00' NOT NULL,
	"provident_fund_employee_percent" numeric(5, 2) DEFAULT '12.00' NOT NULL,
	"provident_fund_employer_percent" numeric(5, 2) DEFAULT '12.00' NOT NULL,
	"esi_employee_percent" numeric(5, 2) DEFAULT '0.75' NOT NULL,
	"esi_employer_percent" numeric(5, 2) DEFAULT '3.25' NOT NULL,
	"professional_tax_monthly" numeric(10, 2) DEFAULT '0.00' NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ip_address" text,
	"user_agent" text
);
--> statement-breakpoint
CREATE TABLE "shifts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"start_time" text NOT NULL,
	"end_time" text NOT NULL,
	"grace_period_minutes" integer DEFAULT 15 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"employee_code" text,
	"username" text NOT NULL,
	"email" text,
	"password_hash" text NOT NULL,
	"full_name" text NOT NULL,
	"role" text DEFAULT 'employee' NOT NULL,
	"phone" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"mfa_enabled" boolean DEFAULT false NOT NULL,
	"mfa_secret" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_employee_code_unique" UNIQUE("employee_code"),
	CONSTRAINT "users_username_unique" UNIQUE("username"),
	CONSTRAINT "users_email_unique" UNIQUE("email")
);
--> statement-breakpoint
ALTER TABLE "attendance_records" ADD CONSTRAINT "attendance_records_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendance_records" ADD CONSTRAINT "attendance_records_shift_id_shifts_id_fk" FOREIGN KEY ("shift_id") REFERENCES "public"."shifts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendance_records" ADD CONSTRAINT "attendance_records_reviewed_by_users_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendance_records" ADD CONSTRAINT "attendance_records_corrected_by_users_id_fk" FOREIGN KEY ("corrected_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_id_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "customer_receipts" ADD CONSTRAINT "customer_receipts_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "employee_documents" ADD CONSTRAINT "employee_documents_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "employee_documents" ADD CONSTRAINT "employee_documents_uploaded_by_users_id_fk" FOREIGN KEY ("uploaded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "employees" ADD CONSTRAINT "employees_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice_allocations" ADD CONSTRAINT "invoice_allocations_invoice_id_invoices_id_fk" FOREIGN KEY ("invoice_id") REFERENCES "public"."invoices"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice_allocations" ADD CONSTRAINT "invoice_allocations_receipt_id_customer_receipts_id_fk" FOREIGN KEY ("receipt_id") REFERENCES "public"."customer_receipts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leave_allocations" ADD CONSTRAINT "leave_allocations_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leave_allocations" ADD CONSTRAINT "leave_allocations_leave_type_id_leave_types_id_fk" FOREIGN KEY ("leave_type_id") REFERENCES "public"."leave_types"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leave_requests" ADD CONSTRAINT "leave_requests_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leave_requests" ADD CONSTRAINT "leave_requests_leave_type_id_leave_types_id_fk" FOREIGN KEY ("leave_type_id") REFERENCES "public"."leave_types"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leave_requests" ADD CONSTRAINT "leave_requests_approved_by_users_id_fk" FOREIGN KEY ("approved_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payroll_periods" ADD CONSTRAINT "payroll_periods_calculated_by_users_id_fk" FOREIGN KEY ("calculated_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payroll_periods" ADD CONSTRAINT "payroll_periods_reviewed_by_users_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payroll_periods" ADD CONSTRAINT "payroll_periods_approved_by_users_id_fk" FOREIGN KEY ("approved_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payroll_periods" ADD CONSTRAINT "payroll_periods_closed_by_users_id_fk" FOREIGN KEY ("closed_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payslips" ADD CONSTRAINT "payslips_payroll_period_id_payroll_periods_id_fk" FOREIGN KEY ("payroll_period_id") REFERENCES "public"."payroll_periods"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payslips" ADD CONSTRAINT "payslips_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payslips" ADD CONSTRAINT "payslips_salary_structure_id_salary_structures_id_fk" FOREIGN KEY ("salary_structure_id") REFERENCES "public"."salary_structures"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_budget_revisions" ADD CONSTRAINT "project_budget_revisions_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_budget_revisions" ADD CONSTRAINT "project_budget_revisions_approved_by_users_id_fk" FOREIGN KEY ("approved_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_commitments" ADD CONSTRAINT "project_commitments_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_commitments" ADD CONSTRAINT "project_commitments_converted_expense_id_project_expenses_id_fk" FOREIGN KEY ("converted_expense_id") REFERENCES "public"."project_expenses"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_expenses" ADD CONSTRAINT "project_expenses_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_expenses" ADD CONSTRAINT "project_expenses_approved_by_users_id_fk" FOREIGN KEY ("approved_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_labour_allocations" ADD CONSTRAINT "project_labour_allocations_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_labour_allocations" ADD CONSTRAINT "project_labour_allocations_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "projects" ADD CONSTRAINT "projects_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "projects" ADD CONSTRAINT "projects_project_manager_id_users_id_fk" FOREIGN KEY ("project_manager_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "salary_payments" ADD CONSTRAINT "salary_payments_payslip_id_payslips_id_fk" FOREIGN KEY ("payslip_id") REFERENCES "public"."payslips"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "salary_payments" ADD CONSTRAINT "salary_payments_paid_by_users_id_fk" FOREIGN KEY ("paid_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "idx_att_unique_daily_check" ON "attendance_records" USING btree ("employee_id","attendance_date","check_type");--> statement-breakpoint
CREATE INDEX "idx_att_date" ON "attendance_records" USING btree ("attendance_date");--> statement-breakpoint
CREATE INDEX "idx_att_review_status" ON "attendance_records" USING btree ("review_status");--> statement-breakpoint
CREATE INDEX "idx_audit_actor" ON "audit_logs" USING btree ("actor_id");--> statement-breakpoint
CREATE INDEX "idx_audit_entity" ON "audit_logs" USING btree ("entity_type","entity_id");--> statement-breakpoint
CREATE INDEX "idx_audit_created" ON "audit_logs" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "idx_rec_num" ON "customer_receipts" USING btree ("receipt_number");--> statement-breakpoint
CREATE INDEX "idx_rec_cust" ON "customer_receipts" USING btree ("customer_id");--> statement-breakpoint
CREATE INDEX "idx_cust_code" ON "customers" USING btree ("customer_code");--> statement-breakpoint
CREATE INDEX "idx_cust_name" ON "customers" USING btree ("business_name");--> statement-breakpoint
CREATE INDEX "idx_docs_employee" ON "employee_documents" USING btree ("employee_id");--> statement-breakpoint
CREATE INDEX "idx_docs_category" ON "employee_documents" USING btree ("category");--> statement-breakpoint
CREATE INDEX "idx_docs_expiry" ON "employee_documents" USING btree ("expiry_date");--> statement-breakpoint
CREATE INDEX "idx_emp_code" ON "employees" USING btree ("employee_code");--> statement-breakpoint
CREATE INDEX "idx_emp_status" ON "employees" USING btree ("employment_status");--> statement-breakpoint
CREATE INDEX "idx_emp_dept" ON "employees" USING btree ("department");--> statement-breakpoint
CREATE INDEX "idx_inv_alloc_invoice" ON "invoice_allocations" USING btree ("invoice_id");--> statement-breakpoint
CREATE INDEX "idx_inv_alloc_receipt" ON "invoice_allocations" USING btree ("receipt_id");--> statement-breakpoint
CREATE INDEX "idx_inv_num" ON "invoices" USING btree ("invoice_number");--> statement-breakpoint
CREATE INDEX "idx_inv_proj" ON "invoices" USING btree ("project_id");--> statement-breakpoint
CREATE INDEX "idx_inv_cust" ON "invoices" USING btree ("customer_id");--> statement-breakpoint
CREATE INDEX "idx_inv_status" ON "invoices" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "idx_leave_alloc_unique" ON "leave_allocations" USING btree ("employee_id","leave_type_id","year");--> statement-breakpoint
CREATE INDEX "idx_leave_emp" ON "leave_requests" USING btree ("employee_id");--> statement-breakpoint
CREATE INDEX "idx_leave_dates" ON "leave_requests" USING btree ("start_date","end_date");--> statement-breakpoint
CREATE INDEX "idx_leave_status" ON "leave_requests" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "idx_payroll_period_unique" ON "payroll_periods" USING btree ("period_month","period_year");--> statement-breakpoint
CREATE INDEX "idx_payroll_period_status" ON "payroll_periods" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "idx_payslips_unique_period_emp" ON "payslips" USING btree ("payroll_period_id","employee_id");--> statement-breakpoint
CREATE INDEX "idx_payslips_emp" ON "payslips" USING btree ("employee_id");--> statement-breakpoint
CREATE INDEX "idx_payslips_pay_status" ON "payslips" USING btree ("payment_status");--> statement-breakpoint
CREATE INDEX "idx_commitments_proj" ON "project_commitments" USING btree ("project_id");--> statement-breakpoint
CREATE INDEX "idx_commitments_status" ON "project_commitments" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_proj_exp_proj" ON "project_expenses" USING btree ("project_id");--> statement-breakpoint
CREATE INDEX "idx_proj_exp_status" ON "project_expenses" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_proj_exp_date" ON "project_expenses" USING btree ("expense_date");--> statement-breakpoint
CREATE INDEX "idx_labour_proj" ON "project_labour_allocations" USING btree ("project_id");--> statement-breakpoint
CREATE INDEX "idx_labour_emp" ON "project_labour_allocations" USING btree ("employee_id");--> statement-breakpoint
CREATE INDEX "idx_proj_code" ON "projects" USING btree ("project_code");--> statement-breakpoint
CREATE INDEX "idx_proj_cust" ON "projects" USING btree ("customer_id");--> statement-breakpoint
CREATE INDEX "idx_proj_status" ON "projects" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_sal_pay_slip" ON "salary_payments" USING btree ("payslip_id");--> statement-breakpoint
CREATE INDEX "idx_sal_pay_date" ON "salary_payments" USING btree ("payment_date");--> statement-breakpoint
CREATE INDEX "idx_sessions_user" ON "sessions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_sessions_expires" ON "sessions" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "idx_users_username" ON "users" USING btree ("username");--> statement-breakpoint
CREATE INDEX "idx_users_emp_code" ON "users" USING btree ("employee_code");--> statement-breakpoint
CREATE INDEX "idx_users_role" ON "users" USING btree ("role");