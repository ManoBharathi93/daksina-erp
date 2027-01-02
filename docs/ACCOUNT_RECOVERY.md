# Account recovery

On the Windows server, open PowerShell in the repository folder and run:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\issue-recovery-code.ps1 admin
```

The helper uses the running Docker application's Compose project and environment
file. It issues a private, single-use code for the exact username, valid for
30 minutes. It does not change the password until the code is used.
Open **Forgot password?** on the login screen and enter the username, code and
new password. All of that account's old sessions are revoked.

For other platforms, use the existing production environment file:

```sh
docker compose --env-file .env.docker run --rm --no-deps migrate npm run user:recovery-code -- admin
```

The recovery update must be built and its migration applied first. An existing
database connection error must also be resolved first; the database user's
password is separate from the portal administrator's password.

After signing in, open **Account recovery** in the sidebar and confirm the
current password to save a code. Saved codes expire after one year. A new code
replaces the old one. A password change invalidates previously issued codes.
Store codes in a password manager or another private place. No email or SMS
provider is required. If both password and code are lost, a verified server
operator must issue a new temporary code.

Inactive or archived accounts cannot be recovered. The database stores only a
digest of each code. Attempts are limited per account and IP in PostgreSQL.
The public reset endpoint does not reveal whether an account exists.
