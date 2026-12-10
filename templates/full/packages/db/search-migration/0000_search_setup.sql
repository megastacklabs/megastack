-- Trigram matching, which the product search uses for typos and codes. drizzle-kit cannot write this line itself,
-- so it ships with the template, before the migration that makes the tables.
CREATE EXTENSION IF NOT EXISTS pg_trgm;
