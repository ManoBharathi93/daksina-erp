CREATE TABLE trial_files (
  key text PRIMARY KEY,
  content bytea NOT NULL,
  size_bytes integer NOT NULL CHECK (size_bytes >= 0 AND size_bytes <= 10485760 AND size_bytes = octet_length(content)),
  mime_type text NOT NULL,
  sha256 text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
