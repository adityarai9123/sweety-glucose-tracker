# sweety-glucose-tracker

Sweety tracks up to four daily blood glucose readings per user. Phase 4 includes
authenticated reading and report APIs, PostgreSQL persistence and a React
placeholder. Charts and frontend workflows are deferred.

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
| TEST_DATABASE_URL | Only for integration tests. Use the separate local sweety_test database. |
| JWT_SECRET | API only. Encode 32 cryptographically random bytes as exactly 64 hexadecimal characters. |
| PORT | Express and Vite proxy target port, integer 1–65535, default 3000 |
| CLIENT_ORIGIN | CORS origin, default http://localhost:5173 |
| NODE_ENV | development (default), production or test |
| APP_TIMEZONE | IANA timezone for today's date and demo data, default Asia/Kolkata |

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
| npm test | Run API, report range, configuration and migration checks without PostgreSQL |
| npm run test:integration | Verify the isolated database, migrate it and run real PostgreSQL tests |
| npm run seed | Add fictional demo data to the development application database |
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

## Reading API

Log in first and retain the session cookie. Browser writes must follow the
origin policy above. Use Content-Type application/json for POST and PATCH.
Every query derives ownership from the verified JWT subject. IDs are positive
PostgreSQL bigint values up to 9223372036854775807, returned as JSON strings.

| Request | Result |
| --- | --- |
| POST /api/readings | 201 with one reading |
| GET /api/readings | 200 with `{"readings":[]}` or a populated array |
| GET /api/readings?date=2024-02-29 | 200 with readings for that day only |
| GET /api/readings/:id | 200 with one reading |
| PATCH /api/readings/:id | 200 with the updated reading |
| DELETE /api/readings/:id | 204 with no body |

Example POST body

```json
{"date":"2024-02-29","timeSlot":"after_lunch","glucoseValue":105}
```

Example single-reading response

```json
{"reading":{"id":"42","date":"2024-02-29","timeSlot":"after_lunch","glucoseValue":105}}
```

PATCH accepts a nonempty subset such as `{"glucoseValue":110}`. Omitting
glucoseValue on PATCH preserves the stored value. Missing glucose on creation
and null or blank glucose on either write return 400 with "Please enter a glucose value."
Numeric strings are rejected. POST requires
all three fields. Unknown fields, including userId, are rejected. Values must
be JSON integers from 40 to 600 mg/dl. Dates must be real YYYY-MM-DD calendar
dates through today in APP_TIMEZONE. Dates remain strings without time conversion.
Results sort newest date first, then morning_fasting (displayed as “Morning (fasting)”), after_breakfast,
after_lunch and after_dinner. Each slot can be used once per user per date.
The database enforces this even during concurrent requests. Value-only edits
remain possible on full days.

Errors use `{"error":"Date cannot be in the future."}` or another message.
Invalid input returns 400, missing or invalid sessions 401, disallowed browser
writes 403, missing or other users' readings 404 and slot or daily conflicts 409.
PostgreSQL enforces uniqueness at write time. The API reads the day again to
explain a conflict, so concurrent edits may affect which 409 message appears.

## Report API

Send the session cookie and exactly one `date=YYYY-MM-DD` query parameter.
All ranges include both endpoints. Reports assume the selected date cannot
be later than today in APP_TIMEZONE, even for a previous-month report.
Missing, impossible, malformed or future dates and extra parameters return
400. Monthly reports also reject January of year 0001 because the previous
month falls outside the supported calendar. Missing or invalid sessions return 401.

| Example request | Inclusive range |
| --- | --- |
| GET /api/reports/daily?date=2026-10-15 | Selected day, October 15 |
| GET /api/reports/mtd?date=2026-10-15 | First day of that month through the selected day, October 1–15 |
| GET /api/reports/monthly?date=2026-10-15 | Entire previous calendar month, September 1–30 |

Each 200 response covers only the signed-in user's readings. The average
weights each reading equally and PostgreSQL rounds it to one decimal place.
JSON numbers can omit a trailing zero. Display the average with one decimal
place when count is positive.

The daily response includes chronological readings from the same database
snapshot as the statistics. Example with two readings

```json
{
  "report": {
    "type": "daily", "selectedDate": "2026-10-15",
    "startDate": "2026-10-15", "endDate": "2026-10-15",
    "highest": 180, "lowest": 95, "average": 137.5, "count": 2,
    "readings": [
      {"id":"42","date":"2026-10-15","timeSlot":"morning_fasting","glucoseValue":95},
      {"id":"43","date":"2026-10-15","timeSlot":"after_lunch","glucoseValue":180}
    ]
  }
}
```

Month-to-date and previous-month responses omit the readings array.
Example month-to-date response

```json
{"report":{"type":"mtd","selectedDate":"2026-10-15","startDate":"2026-10-01","endDate":"2026-10-15","highest":180,"lowest":95,"average":135,"count":4}}
```

An empty range returns 200 with count zero and null glucose statistics.
Daily reports also include `"readings":[]`. Example empty previous month

```json
{"report":{"type":"monthly","selectedDate":"2026-10-15","startDate":"2026-09-01","endDate":"2026-09-30","highest":null,"lowest":null,"average":null,"count":0}}
```

## Testing and local demo

`npm test` uses ephemeral signing keys and isolated repositories without a
database. For `npm run test:integration`, add TEST_DATABASE_URL from .env.example
to the root .env with your local password encoded. Use localhost port 5432,
database sweety_test and role sweety_app with schema creation permissions.
Use a direct URL without query options. The runner never uses DATABASE_URL.
It checks current_database() on every connection, applies migrations in the
test database, creates uniquely named fixtures and removes their rows. Schema
and migration history remain for later runs. Negative SQL checks use savepoints
and always roll back their dedicated transaction. Seed checks use temporary tables.

For a local demo, explicitly set NODE_ENV=development in the root .env or
process environment. The API's default development mode does not enable seeding.
Use a direct local DATABASE_URL for sweety without URL overrides. Both seed and
integration commands verify the connected database name and server loopback
address before writing. Run
`npm run migrate` then `npm run seed`. Sign in with the public fictional
account `sweety-demo@example.invalid` and password `Fictional-Sweety-2026!`.
Never use this public account in production. The seed inserts four synthetic
readings per day from the previous month's first day through today. Reruns
fill missing slots, preserve edits and refuse a mismatched demo account.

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
  and default to now(). PATCH refreshes updated_at.
- Each user and date permits one reading per slot. Allowed slots are
  morning_fasting, after_breakfast, after_lunch and after_dinner.

The migration runner locks and applies pending database/migrations SQL files
in version order in one transaction, recording each version in schema_migrations.
Applied migrations are immutable. Add a new SQL file with the next consecutive
three-digit version starting at 001 (for example, `002_add_index.sql`).
The runner checks version history but does not detect edits to applied SQL.
See [database verification](docs/database.md) for checks and index rationale.
