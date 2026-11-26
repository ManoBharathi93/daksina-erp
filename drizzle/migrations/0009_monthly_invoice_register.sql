CREATE TABLE IF NOT EXISTS "monthly_invoices" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "invoice_number" text NOT NULL UNIQUE,
  "invoice_date" date NOT NULL,
  "company" text NOT NULL,
  "description" text NOT NULL,
  "basic_amount" numeric(16,2) NOT NULL CHECK (basic_amount > 0),
  "gst_percent" numeric(6,2) NOT NULL CHECK (gst_percent >= 0 AND gst_percent <= 100),
  "gst_amount" numeric(16,2) NOT NULL CHECK (gst_amount >= 0),
  "total_amount" numeric(16,2) NOT NULL CHECK (total_amount > 0),
  "invoice_storage_key" text,
  "invoice_file_name" text,
  "created_by" uuid NOT NULL REFERENCES "users"("id"),
  "created_at" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "idx_monthly_invoices_date" ON "monthly_invoices" ("invoice_date");
CREATE INDEX IF NOT EXISTS "idx_monthly_invoices_company" ON "monthly_invoices" ("company");
CREATE TABLE IF NOT EXISTS "monthly_invoice_payments" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "invoice_id" uuid NOT NULL REFERENCES "monthly_invoices"("id") ON DELETE RESTRICT,
  "received_date" date NOT NULL,
  "amount" numeric(16,2) NOT NULL CHECK (amount > 0),
  "receipt_storage_key" text,
  "receipt_file_name" text,
  "note" text,
  "created_by" uuid NOT NULL REFERENCES "users"("id"),
  "created_at" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "idx_monthly_invoice_payments_invoice" ON "monthly_invoice_payments" ("invoice_id");
