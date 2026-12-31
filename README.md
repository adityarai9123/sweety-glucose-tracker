# Sweety — Blood glucose tracker

Sweety is a full-stack web application for the Kenpath assignment. Each user
can record up to four glucose readings per day, review their history and
compare daily and monthly statistics.

[Local setup](#local-setup) · [Local demo account](#local-demo-account) · [Screenshots](#screenshots) ·
[API reference](#api-reference) · [Tests](#testing) · [Architecture](#architecture-and-schema)

## Live Demo

**Open Sweety on Render** — (https://sweety-glucose-tracker-8h0o.onrender.com)

The free Render instance may take about a minute to respond after inactivity.
Choose **Create an account** and register with a fictional name and email
address. Use only **fictional health data** to explore readings, reports and charts.
The [seeded account](#local-demo-account) is for local development only.

## Features

- Register, sign in, restore a session on refresh and sign out across tabs.
- Add, edit and delete personal readings. The dashboard shows open meal slots
  and refreshes the day's highest, lowest, average and count after changes.
- Filter history by date. Review a single day, the month to date or the
  previous calendar month from a responsive desktop or mobile layout.

### Implemented bonuses

1. **Trend charts** show daily averages in both monthly views, with gaps for missing days.
2. **Server-side pagination** returns 20 readings per history page and respects date filters.
3. **React Testing Library tests** cover form validation, edits, failed submissions,
   history navigation, chart rendering and failure states.

## Technology stack

| Layer | Tools |
| --- | --- |
| Client | React 19, React Router, Vite, Recharts, Lucide and CSS |
| API | Node.js, Express 5, Zod, bcrypt, jsonwebtoken, Helmet and CORS |
| Storage | PostgreSQL, pg and versioned SQL migrations |
| Testing | Node.js test runner, Vitest, jsdom, React Testing Library and user-event |

## Local setup

Use Node.js 24.11.1 or a later 24.x release, npm 11 and PostgreSQL 19 with
the `psql` client. The commands below use PowerShell from the repository root.

### PostgreSQL setup

Start PostgreSQL on localhost port 5432. If the role and databases already
exist, **skip their creation**. On a fresh installation, connect as a local
administrator with `psql -U postgres -d postgres` and run the following in
`psql`. The password prompt keeps the password out of command history.

```sql
CREATE ROLE sweety_app LOGIN;
\password sweety_app
CREATE DATABASE sweety OWNER sweety_app;
CREATE DATABASE sweety_test OWNER sweety_app;
\q
```

Only integration tests need `sweety_test`. For pre-existing databases, the
role needs CONNECT on each database, USAGE and CREATE on the target schema
and ownership of objects it migrates.

### Install dependencies and configure the environment

One installation uses the root lockfile for both workspaces.

```powershell
npm ci
if (-not (Test-Path .env)) {
    Copy-Item .env.example .env
}
```

Edit the root `.env` locally before starting the API. Keep it private.
Replace the password placeholders in the URLs you use. Percent-encode
special characters in the password portion only.

| Variable | Purpose |
| --- | --- |
| DATABASE_URL | Required PostgreSQL URL. Replace YOUR_PASSWORD with the percent-encoded password locally. |
| TEST_DATABASE_URL | Only for integration tests. Use the separate local sweety_test database. |
| JWT_SECRET | API only. Encode 32 cryptographically random bytes as exactly 64 hexadecimal characters. |
| PORT | Express and Vite proxy target port, integer 1–65535, default 3000 |
| CLIENT_ORIGIN | CORS origin, default http://localhost:5173 |
| NODE_ENV | development (default), production or test |
| TRUST_PROXY_HOPS | Defaults to 0. Production accepts 1 for a single trusted proxy hop. |
| APP_TIMEZONE | IANA timezone for today's date and demo data, default Asia/Kolkata |

The API rejects malformed keys and repeated patterns. Correct format alone
does not guarantee randomness. Generate a local signing secret in PowerShell
and copy it to the clipboard.

```powershell
node -e "process.stdout.write(require('node:crypto').randomBytes(32).toString('hex'))" | Set-Clipboard
```

Paste it after `JWT_SECRET=` in the root `.env`.
Clear the clipboard afterward. Keep this value out of source
control and client code. Restart the server after changing it.

### Migrate and run

Migration 002 trims and lowercases existing emails. If two accounts would
collide, the transaction rolls back. Review conflicts before retrying.

```powershell
npm run migrate
# Optional for a local demo with NODE_ENV=development
npm run seed
npm run dev
```

Open http://localhost:5173 to register or sign in. Use the same host and port
as CLIENT_ORIGIN so browser writes pass the origin check. To check database
connectivity, visit http://localhost:5173/api/health.
Vite proxies /api to Express. A successful SELECT 1 returns HTTP 200 with
`{"status":"ok"}`. A database failure returns HTTP 503 with
`{"status":"unavailable"}`. Missing DATABASE_URL stops API startup.

| Root command | Action |
| --- | --- |
| npm run dev:client | Start Vite alone |
| npm run dev:server | Start Express in watch mode |
| npm test | Run backend tests followed by the frontend Vitest suite without PostgreSQL |
| npm test -w client | Run just the React Testing Library and chart data tests |
| npm test -w server | Run only the database-independent backend tests |
| npm run test:integration | Verify the isolated database, migrate it and run real PostgreSQL tests |
| npm run seed | Add fictional demo data to the development application database |
| npm run build | Build the client into client/dist |
| npm start | Start Express without watchers. Set NODE_ENV=production to serve the built client. |

## Deployment on Render and Neon

Sweety runs on Render with Neon PostgreSQL. Express serves the React build
and API from one HTTPS origin. Follow these steps to reproduce the deployment.

### 1. Prepare Neon

Create a dedicated Neon project and database near the Render region. In
**Connect**, choose a role that can create and own the application schema
objects. Turn off connection pooling and copy the **direct** connection
string into Render's secret environment settings. Keep it out of Git.

The API uses its own `pg.Pool`. Both the API and the migration runner use
the same direct endpoint. On standard `.neon.tech` hosts, Sweety rejects
`-pooler` endpoints and forces `sslmode=verify-full` for certificate and
hostname verification. Only `sslmode` and `channel_binding` query parameters
are accepted for Neon. See [Neon TLS guidance](https://neon.com/docs/connect/connect-securely)
and [connection pooling](https://neon.com/docs/connect/connection-pooling).

### 2. Configure a Render Node.js Web Service

Connect the reviewed repository and branch as a [Web Service](https://render.com/docs/web-services).
Select Node and leave the root directory at the repository root. Use one
service for the React build and API. Configure these values on Render only.

| Variable | Production setting |
| --- | --- |
| `NODE_VERSION` | `24.11.1` or a supported newer 24.x patch |
| `NODE_ENV` | `production` |
| `DATABASE_URL` | Secret direct Neon URL from step 1 |
| `JWT_SECRET` | New secret generated as above, separate from development |
| `CLIENT_ORIGIN` | Exact public HTTPS origin, e.g. `https://your-service.onrender.com`, without a trailing slash |
| `APP_TIMEZONE` | `Asia/Kolkata` or the desired IANA timezone |
| `PORT` | Leave Render's supplied value in place. Express listens on `0.0.0.0`. |
| `TRUST_PROXY_HOPS` | See the proxy check below. Default `0`. |

Do not upload your local `.env`, supply `TEST_DATABASE_URL`, run the demo
seed or prefix secrets with `VITE_`. Register a fictional account for the demo.

### 3. Build, migrate and start

| Render setting | Command |
| --- | --- |
| Build | `npm ci --include=dev && npm run build` |
| Pre-deploy on a paid web service | `npm run migrate` |
| Start with pre-deploy configured | `npm start` |
| Start on Free without a pre-deploy step | `npm run migrate && npm start` |

Use one start command. The build needs Vite and the client development
dependencies. [Render pre-deploy commands](https://render.com/docs/deploys)
require a paid web service. On Free, the migration check runs on each start.
The transaction advisory lock serializes runners and applied versions are
skipped. A migration failure stops startup.

### 4. Verify HTTPS and the reverse proxy

Render terminates HTTPS. Express serves `client/dist` and handles relative
`/api` requests on the same origin. The production session cookie is
Secure, HttpOnly and SameSite=Strict. Use the configured HTTPS hostname
for login and writes. Update `CLIENT_ORIGIN` if the public domain changes.

For IP rate limiting, use `TRUST_PROXY_HOPS=1` only after verifying all
requests arrive through a trusted ingress that sets the rightmost
`X-Forwarded-For` address to the client IP. Check this again if a CDN or
another proxy is added. With `0`, clients may share the proxy's rate limit.
Never allow unrestricted proxy trust.

Check `/api/health` for HTTP 200, sign in and refresh `/dashboard`,
`/readings` and `/reports`. Check that `/api/unknown` returns JSON 404.
Verify a fictional reading persists after logout and login.

### Free-tier limits

[Render Free](https://render.com/docs/free) spins down after 15 idle minutes
and has monthly usage limits and an ephemeral filesystem.
[Neon Free](https://neon.com/docs/introduction/scale-to-zero) suspends idle
compute after five minutes. Cold starts can exceed the client's 20-second
timeout. Check existing readings before repeating an interrupted write.

## Browser workflow

Run `npm run dev` from the repository root to start both workspaces. For
separate terminals, use `npm run dev:server` and `npm run dev:client`.
The client uses React Router, Lucide icons and CSS design tokens. No database
URL or signing key belongs in the client environment.

- **/register** creates an account and returns to **/login**. Sign in with
  the same credentials. Refreshing a page restores the HttpOnly cookie
  session through GET /api/auth/me. Log out from the sidebar or mobile header.
- **/dashboard** opens on the application's current day. Use the date
  picker or arrows, then choose Add for an empty slot. The reading dialog
  marks occupied slots. Use the pencil to edit and the bin to confirm deletion.
- **/readings** shows 20 readings per page. Previous and Next navigate history.
  Filtering by date or clearing the filter returns to the first page. Editing
  refreshes the current page. Deleting its last row returns to the last available page.
- **/reports** uses the selected date for Daily, Month to date or Monthly
  (previous calendar month). The API supplies all statistics and date ranges.

Authenticated GET /api/calendar returns only `today` (YYYY-MM-DD) and
`timezone` (APP_TIMEZONE). Browser requests use relative /api paths and
include cookies. Vite proxies these requests during development. Production
Express serves the built client and React Router entry point directly.

Select the profile indicator to see the full name and email. Protected tabs
recheck the session on focus and when they become visible. Browsers with
BroadcastChannel also send login and logout notifications without account data
or tokens. Changing accounts cancels outstanding requests and resets the workspace.
If verification fails, retry it before making changes.

Requests time out after 20 seconds. Sweety never retries writes automatically.
After an interrupted save or deletion, reload the readings to check whether
the change reached the server before submitting again.

## Screenshots

These browser captures use fictional test accounts and synthetic readings.

![Dashboard showing a fasting reading and three available slots](docs/screenshots/dashboard.png)

![February report with a daily tooltip and a gap on February 10](docs/screenshots/trend.png)

<details>
<summary>Monthly report on a phone</summary>

![Mobile layout with summary cards and a trend chart](docs/screenshots/trendmobile.png)

</details>

## API reference

| Method and path | Access | Result |
| --- | --- | --- |
| GET /api/health | Public | Database availability, 200 or 503 |
| GET /api/calendar | Signed in | Application date and timezone |

### Authentication API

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

For account-specific requests the browser sends the optional
`X-Expected-User-Id` header. A mismatch with the verified cookie subject
returns HTTP 412 before the operation runs, and the browser checks the session
again. Only the verified JWT subject determines ownership. Other clients can
omit the header. Session discovery uses /api/auth/me without an expected ID.

Use relative `/api` URLs through Vite. For direct same-site requests to the API,
use `credentials: 'include'` from CLIENT_ORIGIN. For state-changing API requests,
any supplied Origin must match CLIENT_ORIGIN. Unexpected origins, including
`null`, receive 403. If Sec-Fetch-Site is present, Origin is mandatory even
for same-site requests. PowerShell and other clients may omit both headers.

Login and registration each allow 10 attempts per IP per 15 minutes, then
return 429. Counters reset on restart. Express uses the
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

### Optional history pagination

With neither page nor limit, GET /api/readings still returns all matching rows
under `readings`. Supplying either enables pagination, with page 1 and limit 20
as defaults. Use positive decimal integers without leading zeros. Page is capped
at 1,000,000 and limit at 100 to bound offset arithmetic. Invalid or repeated
parameters return 400. Use `GET /api/readings?page=1&limit=20` for the first
page or combine with the existing date filter. For example,
`GET /api/readings?date=2024-02-29&page=1&limit=1` might return

```json
{
  "readings": [{"id":"42","date":"2024-02-29","timeSlot":"morning_fasting","glucoseValue":95}],
  "pagination": {"page":1,"limit":1,"total":3,"totalPages":3}
}
```

The total counts only the authenticated user's matching rows. Pages retain
date-descending and chronological slot order. An out-of-range page returns
an empty array with the actual totals. Zero matches means zero total pages.

### Writing readings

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
Malformed values such as abc or 95mg and nonnumeric JSON types return
"Please enter a valid glucose value."
Values below 40 or above 600 return "Value must be between 40 and 600 mg/dl."
Within that range, fractional values such as 95.5 return "Value must be a whole number."
Both forms and the API reject fractions without rounding or truncating them.
The API also rejects numeric strings. POST requires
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
For example, an occupied lunch slot returns “You already have an After lunch
reading for this date.” Creating a fifth reading returns “You can add only 4
readings per day.”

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

Month-to-date and previous-month responses omit the readings array and
include a chronological `trend` of days with readings. Each entry contains
date, average, highest, lowest and count. PostgreSQL computes the trend and
summary in one statement. The overall average uses all individual readings,
even when different days have different counts. The Recharts view covers
every date in the inclusive range. Missing days appear as gaps without
interpolation or zero substitution. Hover over a point or use the keyboard
to explore daily statistics. History pagination never affects the chart.
Example month-to-date response

```json
{
  "report": {
    "type":"mtd","selectedDate":"2026-10-15","startDate":"2026-10-01","endDate":"2026-10-15",
    "highest":180,"lowest":95,"average":135,"count":4,
    "trend":[
      {"date":"2026-10-01","average":132.5,"highest":145,"lowest":120,"count":2},
      {"date":"2026-10-15","average":137.5,"highest":180,"lowest":95,"count":2}
    ]
  }
}
```

An empty range returns 200 with count zero and null glucose statistics.
Daily reports also include `"readings":[]`. Example empty previous month

```json
{"report":{"type":"monthly","selectedDate":"2026-10-15","startDate":"2026-09-01","endDate":"2026-09-30","highest":null,"lowest":null,"average":null,"count":0,"trend":[]}}
```

## Testing

Run these commands from the root. The first runs both database-independent
suites. The next two run each suite separately.

```powershell
npm test
npm test -w server
npm test -w client
```

`npm test` uses ephemeral signing keys and isolated repositories. Frontend
tests use Vitest, jsdom, React Testing Library, jest-dom and user-event with
mocked requests. Neither suite requires a running API or database.

### PostgreSQL integration tests

The separate test database keeps fixture writes and constraint checks away
from application data. For `npm run test:integration`, add TEST_DATABASE_URL from .env.example
to the root .env with your local password encoded. Use localhost port 5432,
database sweety_test and role sweety_app with schema creation permissions.
Use a direct URL without query options. The runner never uses DATABASE_URL.
It checks current_database() on every connection, applies migrations in the
test database, creates uniquely named fixtures and removes their rows. Schema
and migration history remain for later runs. Negative SQL checks use savepoints
and always roll back their dedicated transaction. Seed checks use temporary tables.

## Local demo account

For a local demo, explicitly set NODE_ENV=development in the root .env or
process environment. The API's default development mode does not enable seeding.
Use a direct local DATABASE_URL for sweety without URL overrides. Both seed and
integration commands verify the connected database name and server loopback
address before writing. Run
`npm run migrate` then `npm run seed`. On localhost, sign in with the fictional
account `sweety-demo@example.invalid` and password `Fictional-Sweety-2026!`.
Never use this public account in production. The seed inserts four synthetic
readings per day from the previous month's first day through today. Reruns
fill missing slots, preserve edits and refuse a mismatched demo account.

## Manual browser verification

Run `npm run dev` and open the client URL above. Use only fictional data.

1. Register a disposable account, sign in, refresh and verify the session.
   Check an empty month shows an empty state. Try blank, malformed, fractional
   and out-of-range glucose entries. Verify the form keeps its values.
2. On a past month, add readings on days 1, 2 and 4, with two values on day 1.
   Select day 4 in Month to date. Check the missing day 3 breaks the line,
   the tooltip values match the daily report and the total counts all readings.
3. Choose the next month's first day in Monthly. Check the full previous month.
   Resize to a phone width and check axis labels, tooltips and page overflow.
4. With the seeded local demo, navigate history using Tab and Enter. Check
   page ranges, disabled controls and ordering. Filter from page 2, then clear.
   Edit a page 2 reading and confirm the refreshed value and corresponding report.
5. With a disposable account containing 21 readings, delete the only reading
   on page 2. Expect page 1 with 20 readings. Confirm logout protects all pages.

## Architecture and schema

The browser sends JSON requests to Express. Routes apply session and
validation checks, controllers translate HTTP requests and responses,
services enforce business rules and repositories execute parameterized SQL.
Queries use the verified user ID for ownership, including aggregate counts.
An HttpOnly cookie keeps the JWT out of browser JavaScript and local storage.

PostgreSQL fits the fixed user-to-readings relationship. Compared with a
MongoDB document model, this schema makes foreign keys, slot checks and
grouped date queries straightforward. The four allowed slots combined with
`UNIQUE (user_id, reading_date, time_slot)` cap a day at four readings even
when requests race. Database aggregation keeps report totals and chart
points consistent in one snapshot without transferring the entire history.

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
three-digit version (currently `003` for the next migration).
The runner checks version history but does not detect edits to applied SQL.
See [database verification](docs/database.md) for checks and index rationale.

## Notes

### Assumptions

- Each account represents one person tracking their own glucose in mg/dl across four daily slots.
- All users share one calendar timezone (`APP_TIMEZONE`, default `Asia/Kolkata`).
- The demo runs on a single API instance with in-memory rate limits and uses fictional data only.

### Improvements with More Time

- Automate the manual browser checks across desktop and mobile browsers.
- Let users choose their timezone for date validation and reports.
- Revoke sessions on the server at logout and share rate limits across API instances.
