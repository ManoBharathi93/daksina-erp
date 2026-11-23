CREATE TABLE IF NOT EXISTS "homepage_theme" (
  "id" integer PRIMARY KEY DEFAULT 1 CHECK ("id" = 1),
  "background" text NOT NULL DEFAULT '#ffffff',
  "accent" text NOT NULL DEFAULT '#bc2229',
  "mode" text NOT NULL DEFAULT 'light' CHECK ("mode" IN ('light', 'dark')),
  "updated_by" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);
