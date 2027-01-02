# Keep development and production source synchronized

GitHub main is the shared source history. Use Git to update an existing checkout;
do not copy an older folder over it or replace its .git directory.
Environment files, uploaded files, database volumes and backups are machine-local.
They are not synchronized through Git.

## Update source on another PC

In that PC's repository folder:

```powershell
git status --short
git fetch origin
git pull --ff-only origin main
git rev-parse HEAD
git rev-parse origin/main
```

Commit or back up local source edits before pulling. If Git reports a conflict,
stop and reconcile it; do not discard changes or force-push. The two commit
values should match after synchronization. A source update does not itself
update running Docker containers.

## Update Docker after source is synchronized

Back up the database and uploaded files. Use the SAME environment file and
Compose project as the existing deployment. These commands assume .env.docker;
substitute your actual environment file where necessary:

```powershell
docker compose --env-file .env.docker build app migrate
docker compose --env-file .env.docker run --rm --no-deps migrate
docker compose --env-file .env.docker up -d --no-deps app
docker compose --env-file .env.docker ps
```

Run each step only if the previous one succeeded. Do not delete volumes, reseed
business data or regenerate credentials during a source update.

## Migration histories from older local copies

The upstream migrations 0000 through 0018 remain unchanged. Password recovery
is appended as 0019 and tolerates existing recovery tables.

Some older local copies used a different 0006_password_recovery migration with
a timestamp newer than several upstream business migrations. Drizzle normally
checks only the highest applied timestamp, which could silently skip missing
migrations. The migration runner now stops if earlier expected entries are
missing, or the database is newer than the checkout.

If this check stops an update, preserve a backup and compare
drizzle.__drizzle_migrations with the journal and actual schema before reconciling
that installation. Do not delete history rows or the database to bypass it.
The source synchronization itself does not modify any live database.

## Localhost, LAN and Cloudflare

Valid requests can use the address actually serving Daksina even if
PUBLIC_APP_ORIGIN contains an older address. Cross-site and sibling-site browser
mutations remain blocked, and other trycloudflare.com origins are not trusted.
The reverse proxy must preserve the public host and forwarded protocol.
SESSION_COOKIE_SECURE=auto supports local HTTP while marking HTTPS session
cookies Secure. Use true if all access must require HTTPS.
