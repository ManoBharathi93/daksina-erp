CREATE TABLE "project_staff_assignments" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "project_id" uuid NOT NULL REFERENCES "projects"("id") ON DELETE CASCADE,
  "role" text NOT NULL,
  "user_id" uuid REFERENCES "users"("id"),
  "employee_id" uuid REFERENCES "employees"("id"),
  "created_at" timestamptz DEFAULT now() NOT NULL,
  CONSTRAINT "project_staff_role_check" CHECK ("role" IN ('supervisor', 'safety_officer')),
  CONSTRAINT "project_staff_target_check" CHECK (("role" = 'supervisor' AND "user_id" IS NOT NULL AND "employee_id" IS NULL) OR ("role" = 'safety_officer' AND "employee_id" IS NOT NULL AND "user_id" IS NULL))
);--> statement-breakpoint
CREATE UNIQUE INDEX "project_staff_user_unique" ON "project_staff_assignments" ("project_id", "role", "user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "project_staff_employee_unique" ON "project_staff_assignments" ("project_id", "role", "employee_id");--> statement-breakpoint
CREATE INDEX "project_staff_project_idx" ON "project_staff_assignments" ("project_id");
