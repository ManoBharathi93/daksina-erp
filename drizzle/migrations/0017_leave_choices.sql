ALTER TABLE "leave_requests" ADD COLUMN "custom_type" text;--> statement-breakpoint
INSERT INTO "leave_types" ("code", "name", "is_paid", "annual_quota") VALUES
  ('SL', 'Sick leave', true, '0.00'),
  ('VL', 'Vacation leave', true, '0.00'),
  ('CUSTOM', 'Custom', false, '0.00')
ON CONFLICT ("code") DO UPDATE SET "name" = EXCLUDED."name", "is_active" = true;
