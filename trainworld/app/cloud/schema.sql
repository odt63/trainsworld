CREATE TABLE IF NOT EXISTS revisions (
  id TEXT PRIMARY KEY,
  branch TEXT NOT NULL,
  name TEXT NOT NULL,
  day INTEGER NOT NULL,
  created INTEGER NOT NULL,
  digest TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS revision_history ON revisions(branch, created DESC);
CREATE TABLE IF NOT EXISTS chunks (
  revision TEXT NOT NULL REFERENCES revisions(id) ON DELETE CASCADE,
  part INTEGER NOT NULL,
  data BLOB NOT NULL,
  PRIMARY KEY(revision, part)
);
CREATE TABLE IF NOT EXISTS owner (
  singleton INTEGER PRIMARY KEY CHECK(singleton = 1),
  digest TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  digest TEXT PRIMARY KEY,
  expires INTEGER NOT NULL
);
