CREATE TABLE workshop_bills (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), bill_month date NOT NULL UNIQUE,
 amount numeric(14,2) NOT NULL CHECK (amount > 0), status text NOT NULL DEFAULT 'unpaid' CHECK (status IN ('paid','unpaid')),
 payment_date date, notes text, created_by uuid NOT NULL REFERENCES users(id), created_at timestamptz NOT NULL DEFAULT now(),
 CONSTRAINT workshop_bills_payment_check CHECK ((status = 'paid' AND payment_date IS NOT NULL) OR (status = 'unpaid' AND payment_date IS NULL))
);
CREATE TABLE workshop_movements (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), kind text NOT NULL CHECK (kind IN ('inward','consumption','production','dispatch')),
 material text NOT NULL, material_type text, quantity numeric(16,3) NOT NULL CHECK (quantity > 0), unit text NOT NULL,
 entry_date date NOT NULL, supplier text, invoice_number text, amount numeric(14,2) CHECK (amount >= 0),
 batch_reference text, project_id uuid REFERENCES projects(id), notes text, created_by uuid NOT NULL REFERENCES users(id), created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_workshop_movement_material ON workshop_movements(material, unit);
CREATE TABLE project_consumables (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), project_id uuid NOT NULL REFERENCES projects(id),
 category text NOT NULL, material text NOT NULL, specification text,
 quantity numeric(16,3) NOT NULL CHECK (quantity > 0), unit text NOT NULL, entry_date date NOT NULL,
 amount numeric(14,2) NOT NULL CHECK (amount >= 0), notes text,
 expense_id uuid NOT NULL UNIQUE REFERENCES project_expenses(id), created_by uuid NOT NULL REFERENCES users(id), created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_consumables_project_date ON project_consumables(project_id, entry_date);
CREATE TABLE project_transportation (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), project_id uuid NOT NULL REFERENCES projects(id),
 invoice_number text NOT NULL, invoice_date date NOT NULL, transport_date date NOT NULL,
 amount numeric(14,2) NOT NULL CHECK (amount > 0), transporter text NOT NULL, vehicle_number text NOT NULL,
 invoice_storage_key text, invoice_file_name text, notes text,
 expense_id uuid NOT NULL UNIQUE REFERENCES project_expenses(id), created_by uuid NOT NULL REFERENCES users(id), created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_transport_project_date ON project_transportation(project_id, transport_date);
