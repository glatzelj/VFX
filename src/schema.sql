CREATE TABLE IF NOT EXISTS films (
  id INTEGER PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  year INTEGER NOT NULL CHECK (year BETWEEN 1888 AND 2100),
  director TEXT NOT NULL DEFAULT '',
  vfx_supervisor TEXT NOT NULL DEFAULT '',
  vfx_supervisor_source_url TEXT NOT NULL DEFAULT '',
  poster_url TEXT NOT NULL DEFAULT '',
  poster_credit TEXT NOT NULL DEFAULT '',
  art_motif TEXT NOT NULL DEFAULT '',
  art_color TEXT NOT NULL DEFAULT '',
  synopsis TEXT NOT NULL DEFAULT '',
  vfx_overview TEXT NOT NULL DEFAULT '',
  views INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  CHECK (vfx_supervisor = '' OR vfx_supervisor_source_url <> '')
);

CREATE TABLE IF NOT EXISTS sequences (
  id INTEGER PRIMARY KEY,
  film_id INTEGER NOT NULL REFERENCES films(id) ON DELETE CASCADE,
  slug TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  how_achieved TEXT NOT NULL DEFAULT '',
  classification TEXT NOT NULL DEFAULT 'unknown' CHECK (classification IN ('practical','cgi','hybrid','unknown')),
  software TEXT NOT NULL DEFAULT '',
  production_notes TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'unverified' CHECK (status IN ('verified','unverified','community','demo')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (film_id, slug)
);
CREATE INDEX IF NOT EXISTS sequences_created ON sequences(created_at DESC);

CREATE TABLE IF NOT EXISTS techniques (
  id INTEGER PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL DEFAULT '',
  keywords TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS sequence_techniques (
  sequence_id INTEGER NOT NULL REFERENCES sequences(id) ON DELETE CASCADE,
  technique_id INTEGER NOT NULL REFERENCES techniques(id) ON DELETE CASCADE,
  PRIMARY KEY (sequence_id, technique_id)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS st_technique ON sequence_techniques(technique_id);

CREATE TABLE IF NOT EXISTS studios (
  id INTEGER PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL UNIQUE,
  aliases TEXT NOT NULL DEFAULT '',
  website TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  logo_url TEXT NOT NULL DEFAULT '',
  logo_credit TEXT NOT NULL DEFAULT ''
);

-- A credit names a studio, a person, or a person at a studio. It always carries a source.
CREATE TABLE IF NOT EXISTS credits (
  id INTEGER PRIMARY KEY,
  sequence_id INTEGER NOT NULL REFERENCES sequences(id) ON DELETE CASCADE,
  studio_id INTEGER REFERENCES studios(id) ON DELETE RESTRICT,
  artist TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT '',
  source_url TEXT NOT NULL CHECK (source_url LIKE 'http%'),
  verified INTEGER NOT NULL DEFAULT 0 CHECK (verified IN (0,1)),
  CHECK (studio_id IS NOT NULL OR artist <> '')
);
CREATE INDEX IF NOT EXISTS credits_sequence ON credits(sequence_id);
CREATE INDEX IF NOT EXISTS credits_studio ON credits(studio_id);

CREATE TABLE IF NOT EXISTS sources (
  id INTEGER PRIMARY KEY,
  film_id INTEGER REFERENCES films(id) ON DELETE CASCADE,
  sequence_id INTEGER REFERENCES sequences(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  url TEXT NOT NULL CHECK (url LIKE 'http%'),
  type TEXT NOT NULL DEFAULT 'article',
  notes TEXT NOT NULL DEFAULT '',
  CHECK ((film_id IS NULL) <> (sequence_id IS NULL))
);
CREATE INDEX IF NOT EXISTS sources_film ON sources(film_id);
CREATE INDEX IF NOT EXISTS sources_sequence ON sources(sequence_id);

-- Search index, rebuilt from the tables above after every admin change.
CREATE VIRTUAL TABLE IF NOT EXISTS search USING fts5(
  film, title, people, studios, techniques, body,
  tokenize = 'porter unicode61 remove_diacritics 2', prefix = '2 3'
);
-- Unstemmed words, used only to suggest corrections for misspelt searches.
CREATE TABLE IF NOT EXISTS search_words (word TEXT PRIMARY KEY, uses INTEGER NOT NULL) WITHOUT ROWID;
