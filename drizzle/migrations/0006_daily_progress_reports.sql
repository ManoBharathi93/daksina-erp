CREATE TABLE IF NOT EXISTS "daily_progress_reports" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "project_id" uuid NOT NULL REFERENCES "projects"("id") ON DELETE cascade,
  "report_date" date NOT NULL,
  "status" text DEFAULT 'draft' NOT NULL,
  "work_items" text DEFAULT '[]' NOT NULL,
  "manpower" text DEFAULT '[]' NOT NULL,
  "equipment" text DEFAULT '[]' NOT NULL,
  "materials" text DEFAULT '[]' NOT NULL,
  "diesel_litres" numeric(10,2) DEFAULT '0' NOT NULL,
  "delays" text DEFAULT '' NOT NULL,
  "safety_notes" text DEFAULT '' NOT NULL,
  "next_work" text DEFAULT '' NOT NULL,
  "photos" text DEFAULT '[]' NOT NULL,
  "submitted_by" uuid NOT NULL REFERENCES "users"("id"),
  "submitted_at" timestamptz,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL,
  CONSTRAINT "daily_report_status_check" CHECK ("status" IN ('draft', 'submitted'))
);
CREATE UNIQUE INDEX IF NOT EXISTS "idx_daily_report_project_date" ON "daily_progress_reports" ("project_id", "report_date");
CREATE INDEX IF NOT EXISTS "idx_daily_report_date" ON "daily_progress_reports" ("report_date");
