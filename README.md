# sweety-glucose-tracker

Sweety will track up to four daily blood glucose readings per user and provide
daily, month-to-date and previous-month summaries. Phase 2 provides an Express
authentication and health API, PostgreSQL schema and a React placeholder.

## Local setup

Use Node.js 24, npm 11 and the existing PostgreSQL 19 installation.
In PowerShell at the repository root, run the following once.

```powershell
npm ci
if (-not (Test-Path .env)) {
    Copy-Item .env.example .env
}
```

Edit the root `.env` locally before starting the API. Keep it private.
The existing `sweety_app` role needs CONNECT on `sweety` and USAGE and CREATE
on the target schema. PostgreSQL runs on localhost port 5432.
Use the existing database and role. No Docker setup is needed.

| Variable | Purpose |
| --- | --- |
| DATABASE_URL | Required PostgreSQL URL. Replace YOUR_PASSWORD with the percent-encoded password locally. |
| JWT_SECRET | API only. Encode 32 cryptographically random bytes as exactly 64 hexadecimal characters. |
| PORT | Express and Vite proxy target port, integer 1–65535, default 3000 |
| CLIENT_ORIGIN | CORS origin, default http://localhost:5173 |
| NODE_ENV | development (default), production or test |
| APP_TIMEZONE | Reserved for later date validation, default Asia/Kolkata |

The API rejects malformed keys and repeated patterns. Correct format alone
does not guarantee randomness. Generate a local signing secret in PowerShell
and copy it to the clipboard.

```powershell
node -e "process.stdout.write(require('node:crypto').randomBytes(32).toString('hex'))" | Set-Clipboard
```

Paste it after `JWT_SECRET=` in the root `.env`, adding the key if upgrading
from Phase 1. Clear the clipboard afterward. Keep this value out of source
control and client code. Restart the server after changing it.

Migration 002 trims and lowercases existing emails. If two accounts would
collide, the transaction rolls back. Review conflicts before retrying.

```powershell
npm run migrate
npm run dev
```

Open http://localhost:5173 and visit http://localhost:5173/api/health.
Vite proxies /api to Express. A successful SELECT 1 returns HTTP 200 with
`{"status":"ok"}`. A database failure returns HTTP 503 with
`{"status":"unavailable"}`. Missing DATABASE_URL stops API startup.

| Root command | Action |
| --- | --- |
| npm run dev:client | Start Vite alone |
| npm run dev:server | Start Express in watch mode |
| npm test | Run HTTP, authentication, configuration and migration checks without PostgreSQL |
| npm run build | Build the client into client/dist |

## Authentication API

| Method and path | Input | Success |
| --- | --- | --- |
| POST /api/auth/register | JSON name, email, password | 201 with user profile, no session |
| POST /api/auth/login | JSON email, password | 200 with user profile and session cookie |
| GET /api/auth/me | Session cookie | 200 with current user profile |
| POST /api/auth/logout | Optional session cookie | 204 and expired cookie, repeatable |

Profiles use `{ "user": { "id": "1", "name": "Demo", "email": "demo@example.com" } }`.
Zod trims names (1–100 characters) and rejects embedded null characters.
Registration and login trim surrounding whitespace and lowercase the entire
email address before validating its format and 254-character limit. Storage,
uniqueness and lookup use that normalized address. Dots and plus tags remain intact.
Passwords retain whitespace and must contain at least 8 characters and at
most 72 UTF-8 bytes. bcrypt hashes passwords at cost 12. Validation errors
return 400, non-JSON submissions 415, duplicate registration 409 and invalid
credentials or sessions 401.

Login signs an eight-hour HS256 JWT with the user ID as subject. The browser
stores it in the HttpOnly, SameSite=Strict `sweety_session` cookie scoped to
`/api`. Production enables Secure and requires HTTPS. Logout clears the cookie.
A copied token remains valid until expiry unless the signing key changes.

Use relative `/api` URLs through Vite. For direct same-site requests to the API,
use `credentials: 'include'` from CLIENT_ORIGIN. For state-changing API requests,
any supplied Origin must match CLIENT_ORIGIN. Unexpected origins, including
`null`, receive 403. If Sec-Fetch-Site is present, Origin is mandatory even
for same-site requests. PowerShell and other clients may omit both headers.

Login and registration each allow 10 attempts per IP per 15 minutes, then
return 429. In-memory counters suit this single-instance assignment and reset
on restart. Multiple instances would need a shared store. Express uses the
direct peer IP by default, so clients behind a proxy may share one limit.
Only trust known proxy hops if deploying behind a reverse proxy.

Tests use isolated users and ephemeral signing keys with real bcrypt and JWT
operations. They do not apply migrations or access the application database.

## Architecture and schema

Both npm workspaces use JavaScript ES modules. The server loads the root
environment with dotenv relative to its config module. The HTTP entry point
passes a pg pool into the Express app and drains HTTP before closing the pool
on SIGINT or SIGTERM with a 10-second deadline. Helmet, CORS and JSON parsing precede routes and shared
error handlers.

- **users** has a generated bigint primary key, required name, unique email,
  password_hash and created_at.
- **glucose_readings** has a generated bigint primary key, user_id referencing
  users, reading_date (DATE), time_slot, integer glucose_value (40–600),
  created_at and updated_at. All fields are required. Timestamps use timestamptz
  and default to now(). Future updates must set updated_at.
- Each user and date permits one reading per slot. Allowed slots are
  morning_fasting, after_breakfast, after_lunch and after_dinner.

The migration runner locks and applies pending database/migrations SQL files
in version order in one transaction, recording each version in schema_migrations.
Applied migrations are immutable. Add a new SQL file with the next consecutive
three-digit version starting at 001 (for example, `002_add_index.sql`).
The runner checks version history but does not detect edits to applied SQL.
See [database verification](docs/database.md) for checks and index rationale.
