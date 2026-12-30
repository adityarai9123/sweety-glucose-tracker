# sweety-glucose-tracker

Sweety will track up to four daily blood glucose readings per user and provide
daily, month-to-date and previous-month summaries. Phase 1 provides a React
placeholder, Express health API and PostgreSQL schema.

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
| PORT | Express and Vite proxy target port, integer 1–65535, default 3000 |
| CLIENT_ORIGIN | CORS origin, default http://localhost:5173 |
| NODE_ENV | development (default), production or test |
| APP_TIMEZONE | Reserved for later date validation, default Asia/Kolkata |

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
| npm test | Run HTTP, configuration and migration checks without PostgreSQL |
| npm run build | Build the client into client/dist |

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
