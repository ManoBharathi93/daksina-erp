DO $$ BEGIN
 ALTER TABLE "payslips" ADD CONSTRAINT "payslips_nonnegative_payment_check" CHECK ("amount_paid" >= 0 AND "salary_outstanding" >= 0 AND "advance_recovery" >= 0);
EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN
 ALTER TABLE "payslips" ADD CONSTRAINT "payslips_paid_not_above_net_check" CHECK ("amount_paid" <= "net_payable");
EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN
 ALTER TABLE "salary_payments" ADD CONSTRAINT "salary_payments_positive_check" CHECK ("amount_paid" > 0);
EXCEPTION WHEN duplicate_object THEN null; END $$;
CREATE UNIQUE INDEX IF NOT EXISTS "idx_salary_payment_reference_unique" ON "salary_payments" USING btree ("payslip_id", "reference_number");
DO $$ BEGIN
 ALTER TABLE "employee_advances" ADD CONSTRAINT "employee_advances_amount_check" CHECK ("amount" > 0 AND "recovered_amount" >= 0 AND "recovered_amount" <= "amount");
EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN
 ALTER TABLE "employee_advances" ADD CONSTRAINT "employee_advances_frequency_check" CHECK ("frequency" IN ('daily', 'weekly', 'one_time'));
EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN
 ALTER TABLE "employee_advances" ADD CONSTRAINT "employee_advances_status_check" CHECK ("status" IN ('outstanding', 'partially_recovered', 'recovered', 'cancelled'));
EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN
 ALTER TABLE "advance_recoveries" ADD CONSTRAINT "advance_recoveries_positive_check" CHECK ("amount" > 0);
EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN
 ALTER TABLE "project_progress_updates" ADD CONSTRAINT "project_progress_percent_check" CHECK ("progress_percent" >= 0 AND "progress_percent" <= 100);
EXCEPTION WHEN duplicate_object THEN null; END $$;
