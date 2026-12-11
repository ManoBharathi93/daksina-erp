CREATE TABLE IF NOT EXISTS "role_permissions" (
  "role" text NOT NULL,
  "module" text NOT NULL,
  "can_read" boolean NOT NULL DEFAULT false,
  "can_create" boolean NOT NULL DEFAULT false,
  "can_update" boolean NOT NULL DEFAULT false,
  "updated_by" uuid REFERENCES "users"("id"),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "role_permissions_role_module" UNIQUE ("role", "module")
);
