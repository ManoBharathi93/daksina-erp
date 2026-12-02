CREATE TABLE IF NOT EXISTS dashboard_layouts (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  widgets text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
