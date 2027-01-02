# Daksina ERP web application

Source repository for the Daksina Techno Fab company website and ERP.
Built with Next.js 16, React 19, TypeScript, PostgreSQL 16 and Drizzle.

Includes attendance, workforce administration, project expenses and progress,
payroll, customer access, account administration, and website enquiries.

For updates across PCs, follow [source synchronization](docs/SOURCE-SYNC.md).
For forgotten passwords, see [account recovery](docs/ACCOUNT_RECOVERY.md).
Recovery uses private, single-use codes without an email service.

## Render trial

In Render, choose **New → Blueprint**, authorize access to this GitHub
repository, select the main branch, and use the root render.yaml.

The blueprint requests a free web service and a free PostgreSQL database.
Supply only the initial administrator password hash in Render's setup form.
No AWS account or external storage credentials are needed. Never commit credentials.
Follow [the deployment guide](docs/RENDER-TRIAL.md) for the required values.

The service is not live merely because this repository exists. Deployment must
finish and its health check must pass before inviting testers.

Free PostgreSQL expires after 30 days. Export trial data before expiry.
Free web hosting sleeps when idle. Trial uploads are stored in PostgreSQL and
survive web-service restarts. Limits: 100 MiB total uploads, 10 MiB per file.
Export the full database, including these uploads, before the trial expires.

## Local development

Use Node.js 22 and PostgreSQL 16. Run npm ci, copy .env.example to .env,
and configure your database and storage. Then run npm run db:migrate and npm run dev.
For an empty database, configure INITIAL_ADMIN_USERNAME,
INITIAL_ADMIN_FULL_NAME and a bcrypt cost-12 INITIAL_ADMIN_PASSWORD_HASH, then run
npx tsx scripts/bootstrap-trial.ts. First login requires a password change.

This web-only export excludes the Windows manager, business records, backups,
local credentials and demonstration seed accounts. No demo passwords are supplied.

## Verification and operation

Run npm run build for the production build. Unit tests are in tests; the
integration suite requires a dedicated database with fixture master records
and explicitly supplied test passwords. Do not run destructive test workflows
against business data. scripts/check-enquiries.ts creates temporary test users
and enquiries, checks the HTTP and browser workflows, then removes its own fixtures.

See [the user manual](docs/USER-MANUAL.md) for day-to-day use.
