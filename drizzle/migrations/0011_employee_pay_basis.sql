ALTER TABLE salary_structures ADD COLUMN IF NOT EXISTS pay_basis text NOT NULL DEFAULT 'monthly';
