# Database verification

After configuring the root .env, run `npm run migrate` twice. The second run should skip 001 and 002.
Connect to sweety as sweety_app and check the ledger and constraints in psql.

```sql
SELECT version, applied_at FROM schema_migrations ORDER BY version;
\d users
\d glucose_readings
```

Expect versions 001 and 002 and the users_email_normalized check constraint.
Before upgrading, count email collision groups without displaying addresses.

```sql
SELECT count(*) FROM (
  SELECT 1 FROM users
  GROUP BY lower(regexp_replace(email, '^[[:space:]]+|[[:space:]]+$', '', 'g'))
  HAVING count(*) > 1
) AS conflicts;
```

If the count is positive, resolve account ownership before migrating.
The unique B-tree on
(user_id, reading_date, time_slot) supports equality on user_id followed by
a date range. Avoid a second index on the same prefix.

On disposable test data within a transaction, verify that 40 and 600 succeed
in different slots and 39, 601, duplicate slots, unknown slots, nonexistent
user IDs and duplicate emails fail. Use a savepoint before each expected
failure and roll back to it afterward. Roll back the transaction at the end.
Identity sequences can still advance.
