CREATE TABLE project_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES projects(id),
  employee_id uuid NOT NULL REFERENCES employees(id),
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  planned_date date NOT NULL,
  status text NOT NULL DEFAULT 'planned' CHECK (status IN ('planned','in_progress','done')),
  completion_note text NOT NULL DEFAULT '',
  photo_key text,
  completed_at timestamptz,
  created_by uuid NOT NULL REFERENCES users(id),
  updated_by uuid NOT NULL REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX idx_project_tasks_project_date ON project_tasks(project_id, planned_date);
--> statement-breakpoint
CREATE INDEX idx_project_tasks_employee_date ON project_tasks(employee_id, planned_date);
