CREATE TABLE "customer_purchase_orders" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "po_number" text NOT NULL,
  "po_date" date NOT NULL,
  "customer_id" uuid NOT NULL REFERENCES "customers"("id"),
  "project_id" uuid NOT NULL REFERENCES "projects"("id"),
  "site_location" text NOT NULL,
  "work_description" text NOT NULL,
  "basic_value" numeric(16,2) NOT NULL CHECK (basic_value > 0),
  "gst_percent" numeric(6,2) NOT NULL CHECK (gst_percent >= 0 AND gst_percent <= 100),
  "status" text NOT NULL DEFAULT 'active' CHECK (status IN ('active','pending','completed','cancelled')),
  "document_key" text,
  "document_file_name" text,
  "created_by" uuid NOT NULL REFERENCES "users"("id"),
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "uq_customer_purchase_order" UNIQUE ("customer_id", "po_number")
);
CREATE INDEX "idx_customer_po_date" ON "customer_purchase_orders"("po_date");
CREATE INDEX "idx_customer_po_project" ON "customer_purchase_orders"("project_id");
CREATE TABLE "customer_po_additions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "po_id" uuid NOT NULL REFERENCES "customer_purchase_orders"("id") ON DELETE RESTRICT,
  "addition_date" date NOT NULL,
  "amount" numeric(16,2) NOT NULL CHECK (amount > 0),
  "reference" text NOT NULL,
  "note" text,
  "document_key" text,
  "document_file_name" text,
  "created_by" uuid NOT NULL REFERENCES "users"("id"),
  "created_at" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX "idx_customer_po_additions_po" ON "customer_po_additions"("po_id");
