# Working on Sweety

- Use JavaScript ES modules, npm workspaces, React/Vite, Express and PostgreSQL via pg. Keep scripts compatible with Windows PowerShell.
- Work on the requested phase only. Phase 1 covers scaffolding, health and schema. Wait for explicit scope before adding authentication, reading operations, reports or charts. Stop for review before committing or pushing.
- Keep app assembly separate from HTTP startup. Put endpoints in routes, HTTP handling in controllers, business rules in services, parameterized SQL in repositories, request checks in validators and shared HTTP behavior in middleware. Add modules when needed. Keep configuration in config and reusable helpers in utils.
- Use root .env locally. Document keys in .env.example. Never expose secrets, connection details or stacks to clients or logs. Never create or replace the existing database or role.
- Keep migrations append-only with unique three-digit prefixes. The runner owns transactions. Preserve the four slots, per-user daily uniqueness and inclusive 40–600 bounds. Future APIs must scope access to the authenticated user and validate calendar dates using APP_TIMEZONE.
- Add tests for changed behavior, including failure paths. Run npm test and npm run build. For schema changes follow docs/database.md when a configured database is available. Report unverified behavior, changed files and setup steps at each review.
