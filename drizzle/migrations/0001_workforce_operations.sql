ALTER TABLE "customers" ADD COLUMN IF NOT EXISTS "portal_user_id" uuid;
DO $$ BEGIN
 ALTER TABLE "customers" ADD CONSTRAINT "customers_portal_user_id_users_id_fk" FOREIGN KEY ("portal_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null;
END $$;
CREATE UNIQUE INDEX IF NOT EXISTS "customers_portal_user_id_unique" ON "customers" USING btree ("portal_user_id");

CREATE TABLE IF NOT EXISTS "employee_advances" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "employee_id" uuid NOT NULL,
  "advance_date" date NOT NULL,
  "frequency" text NOT NULL,
  "amount" numeric(14, 2) NOT NULL,
  "recovered_amount" numeric(14, 2) DEFAULT '0.00' NOT NULL,
  "status" text DEFAULT 'outstanding' NOT NULL,
  "notes" text,
  "created_by" uuid NOT NULL,
  "updated_by" uuid NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "employee_advances_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action,
  CONSTRAINT "employee_advances_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action,
  CONSTRAINT "employee_advances_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action
);
CREATE INDEX IF NOT EXISTS "idx_advances_employee" ON "employee_advances" USING btree ("employee_id");
CREATE INDEX IF NOT EXISTS "idx_advances_date" ON "employee_advances" USING btree ("advance_date");
CREATE INDEX IF NOT EXISTS "idx_advances_status" ON "employee_advances" USING btree ("status");

CREATE TABLE IF NOT EXISTS "advance_recoveries" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "advance_id" uuid NOT NULL,
  "payslip_id" uuid NOT NULL,
  "amount" numeric(14, 2) NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "advance_recoveries_advance_id_employee_advances_id_fk" FOREIGN KEY ("advance_id") REFERENCES "public"."employee_advances"("id") ON DELETE cascade ON UPDATE no action,
  CONSTRAINT "advance_recoveries_payslip_id_payslips_id_fk" FOREIGN KEY ("payslip_id") REFERENCES "public"."payslips"("id") ON DELETE cascade ON UPDATE no action
);
CREATE UNIQUE INDEX IF NOT EXISTS "idx_advance_recovery_unique" ON "advance_recoveries" USING btree ("advance_id", "payslip_id");
CREATE INDEX IF NOT EXISTS "idx_advance_recovery_payslip" ON "advance_recoveries" USING btree ("payslip_id");

CREATE TABLE IF NOT EXISTS "project_progress_updates" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "project_id" uuid NOT NULL,
  "update_date" date NOT NULL,
  "progress_percent" numeric(5, 2) NOT NULL,
  "summary" text NOT NULL,
  "milestone" text,
  "created_by" uuid NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "project_progress_updates_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action,
  CONSTRAINT "project_progress_updates_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action
);
CREATE INDEX IF NOT EXISTS "idx_progress_project" ON "project_progress_updates" USING btree ("project_id");
CREATE INDEX IF NOT EXISTS "idx_progress_date" ON "project_progress_updates" USING btree ("update_date");

UPDATE "customers"
SET "portal_user_id" = (SELECT "id" FROM "users" WHERE "username" = 'customer.lt' LIMIT 1)
WHERE "customer_code" = 'CUST-001' AND "portal_user_id" IS NULL;
