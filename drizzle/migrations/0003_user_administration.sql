ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "must_change_password" boolean DEFAULT false NOT NULL;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "password_changed_at" timestamp with time zone;

DO $$ BEGIN
 ALTER TABLE "users" ADD CONSTRAINT "users_role_check" CHECK ("role" IN ('owner_admin', 'hr_manager', 'payroll_manager', 'project_manager', 'supervisor', 'accountant', 'employee', 'customer_client'));
EXCEPTION WHEN duplicate_object THEN null; END $$;

CREATE UNIQUE INDEX IF NOT EXISTS "idx_employee_user_unique" ON "employees" USING btree ("user_id");
