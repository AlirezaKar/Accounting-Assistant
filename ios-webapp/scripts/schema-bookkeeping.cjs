"use strict";

// The table the migration runner uses to remember which files have run.
//
// It lives here rather than in a handler because scripts/build.cjs refuses DDL
// outside db/migrations, and it is not schema: it is the runner's notebook. The
// local `npm run db:migrate` script and the deployed /api/admin/migrate
// endpoint share this one definition, so both record migrations identically.

const CREATE_SQL = `
  CREATE TABLE IF NOT EXISTS schema_migrations (
    name text PRIMARY KEY,
    checksum text,
    applied_at timestamptz NOT NULL DEFAULT now()
  )
`;

module.exports = { CREATE_SQL };
