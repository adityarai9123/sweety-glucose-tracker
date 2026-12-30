# Working on Sweety

- Use JavaScript ES modules, npm workspaces, React/Vite, Express and PostgreSQL via pg. Keep scripts compatible with Windows PowerShell.
- Phase 2 covers registration, login, logout and authenticated profiles. Wait for explicit scope before adding reading operations, reports, charts or frontend features. Stop for review before committing or pushing.
- Protect private routes with the session middleware. Derive ownership exclusively from verified req.user.id. Keep browser writes behind the API origin check. Never log cookies, JWTs, passwords or hashes. Keep JWT_SECRET server-only and migrations independent of it.
- Normalize emails before lookup and insertion. Preserve password whitespace and the 72-byte bcrypt limit. Run authentication tests with isolated repositories and temporary signing keys.
- Keep app assembly separate from HTTP startup. Put endpoints in routes, HTTP handling in controllers, business rules in services, parameterized SQL in repositories, request checks in validators and shared HTTP behavior in middleware. Add modules when needed. Keep configuration in config and reusable helpers in utils.
- Use root .env locally. Document keys in .env.example. Never expose secrets, connection details or stacks to clients or logs. Never create or replace the existing database or role.
- Keep migrations append-only with unique three-digit prefixes. The runner owns transactions. Preserve the four slots, per-user daily uniqueness and inclusive 40–600 bounds. Future APIs must scope access to the authenticated user and validate calendar dates using APP_TIMEZONE.
- Add tests for changed behavior, including failure paths. Run npm test and npm run build. For schema changes follow docs/database.md when a configured database is available. Report unverified behavior, changed files and setup steps at each review.
