-- Один список на пристрій: owner_hash UNIQUE.
CREATE TABLE lists (
  id         TEXT PRIMARY KEY,
  share_id   TEXT UNIQUE NOT NULL,
  owner_hash TEXT UNIQUE NOT NULL,
  title      TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  gen_day    TEXT,
  gen_count  INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE items (
  id          TEXT PRIMARY KEY,
  list_id     TEXT NOT NULL REFERENCES lists(id) ON DELETE CASCADE,
  position    REAL NOT NULL,
  title       TEXT NOT NULL,
  note        TEXT NOT NULL DEFAULT '',
  links       TEXT NOT NULL,
  tags        TEXT NOT NULL DEFAULT '[]',
  want_most   INTEGER NOT NULL DEFAULT 0,
  image_hint  TEXT NOT NULL DEFAULT '',
  image_key   TEXT,
  image_kind  TEXT,
  image_w     INTEGER,
  image_h     INTEGER,
  preview_key TEXT,
  preview_w   INTEGER,
  preview_h   INTEGER,
  gen_n       INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL
);
CREATE INDEX items_list ON items(list_id, position);

-- Окрема таблиця: жоден запис власника в items її не зачіпає, а читання власника її не торкається.
CREATE TABLE reservations (
  item_id    TEXT PRIMARY KEY REFERENCES items(id) ON DELETE CASCADE,
  by_hash    TEXT NOT NULL,
  created_at TEXT NOT NULL
);

-- Загальний ліміт генерацій на добу (UTC).
CREATE TABLE counters (
  day       TEXT PRIMARY KEY,
  gen_count INTEGER NOT NULL DEFAULT 0
);
