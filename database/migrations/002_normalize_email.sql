-- The existing UNIQUE constraint aborts the transaction on any collision.
UPDATE users
SET email = lower(regexp_replace(email, '^[[:space:]]+|[[:space:]]+$', '', 'g'))
WHERE email <> lower(regexp_replace(email, '^[[:space:]]+|[[:space:]]+$', '', 'g'));

ALTER TABLE users ADD CONSTRAINT users_email_normalized CHECK (
  email = lower(email) AND email !~ '^[[:space:]]|[[:space:]]$'
);
