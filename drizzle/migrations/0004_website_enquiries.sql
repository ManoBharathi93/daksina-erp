CREATE TABLE website_enquiries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_key uuid NOT NULL UNIQUE,
  name text NOT NULL,
  company text NOT NULL,
  email text NOT NULL,
  service text NOT NULL,
  message text NOT NULL,
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new','contacted','quoted','won','closed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX website_enquiries_created_idx ON website_enquiries(created_at);
CREATE INDEX website_enquiries_email_created_idx ON website_enquiries(email,created_at);
CREATE TABLE website_enquiry_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  enquiry_id uuid NOT NULL REFERENCES website_enquiries(id) ON DELETE CASCADE,
  actor_id uuid NOT NULL REFERENCES users(id),
  actor_name text NOT NULL,
  status text NOT NULL,
  note text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX website_enquiry_history_enquiry_idx ON website_enquiry_history(enquiry_id);
