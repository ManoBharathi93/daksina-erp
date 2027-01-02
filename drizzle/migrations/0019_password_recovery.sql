CREATE TABLE IF NOT EXISTS "password_recovery_codes" (
  "user_id" uuid PRIMARY KEY REFERENCES "users"("id") ON DELETE CASCADE,
  "code_hash" text NOT NULL,
  "password_version" text NOT NULL,
  "expires_at" timestamp with time zone NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "password_recovery_attempts" (
  "scope_hash" text PRIMARY KEY,
  "attempts" integer NOT NULL,
  "resets_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_password_recovery_attempts_reset" ON "password_recovery_attempts" ("resets_at");
