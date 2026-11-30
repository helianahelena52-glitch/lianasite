-- Vade Mecum Vivo — esquema do banco (SQLite; equivalente em Postgres na etapa 6).
-- Conteúdo público (leis, remissões, jurisprudência) é gerado a partir de data/*.json por `npm run db:build`.

PRAGMA foreign_keys = ON;

CREATE TABLE laws (
  id           TEXT PRIMARY KEY,          -- "cdc", "cf88"
  short        TEXT NOT NULL,             -- "CDC"
  title        TEXT NOT NULL,
  kind         TEXT NOT NULL,             -- cf | lei | lc | dl | decreto | mp | ec
  number       TEXT,
  date         TEXT,                      -- assinatura, AAAA-MM-DD
  ementa       TEXT,
  urn          TEXT,                      -- URN LexML
  url          TEXT NOT NULL,             -- fonte oficial (Planalto) — sempre exibida
  grp          TEXT,                      -- constituicao | codigo | estatuto | lei
  collected_at TEXT,                      -- última verificação na fonte
  updated_at   TEXT,                      -- última mudança detectada no texto
  n_arts       INTEGER,
  n_units      INTEGER
);

-- Sumário: Parte/Livro/Título/Capítulo/Seção (idx = posição em law.items).
CREATE TABLE headings (
  law_id TEXT NOT NULL REFERENCES laws(id),
  idx    INTEGER NOT NULL,
  level  INTEGER NOT NULL,                -- 0 parte … 5 subseção
  text   TEXT NOT NULL,
  PRIMARY KEY (law_id, idx)
);

-- Dispositivos. id estável: lei:artN[:pN|:pu][:iROMANO][:aLETRA][:nITEM]
CREATE TABLE units (
  id        TEXT PRIMARY KEY,
  law_id    TEXT NOT NULL REFERENCES laws(id),
  art_key   TEXT NOT NULL,                -- "18", "1015", "54-A", "ADCT-10"
  kind      TEXT NOT NULL,                -- art | par | inc | al | item
  label     TEXT NOT NULL,                -- "§ 1º"
  cite      TEXT NOT NULL,                -- "CDC, art. 18, § 1º"
  text      TEXT NOT NULL,                -- sem as notas de alteração
  notes     TEXT NOT NULL DEFAULT '[]',   -- JSON: ["(Redação dada pela Lei nº …)"]
  ord       INTEGER NOT NULL,             -- ordem na lei
  parent_id TEXT,
  path      TEXT NOT NULL DEFAULT '[]',   -- JSON: índices de headings acima
  revoked   INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX units_law_ord ON units(law_id, ord);
CREATE INDEX units_art ON units(law_id, art_key);

-- Remissões pré-calculadas (origem → destino).
CREATE TABLE refs (
  src      TEXT NOT NULL REFERENCES units(id),
  start    INTEGER NOT NULL,              -- posição do trecho em units.text
  "end"    INTEGER NOT NULL,
  snippet  TEXT NOT NULL,                 -- "inciso I do § 1º deste artigo"
  dst      TEXT,                          -- NULL = não resolvida (link pontilhado)
  dst_law  TEXT,
  label    TEXT NOT NULL,                 -- "CDC, art. 18, § 1º, I"
  reason   TEXT                           -- law-not-in-collection | art-not-found | …
);
CREATE INDEX refs_src ON refs(src);
CREATE INDEX refs_dst ON refs(dst);

-- Histórico de alterações por dispositivo (diff entre coletas).
CREATE TABLE unit_history (
  unit_id      TEXT NOT NULL,
  law_id       TEXT NOT NULL,
  date         TEXT NOT NULL,
  type         TEXT NOT NULL,             -- added | removed | changed
  before       TEXT,
  after        TEXT,
  notes_before TEXT,
  notes_after  TEXT
);
CREATE INDEX unit_history_unit ON unit_history(unit_id);

-- Jurisprudência.
CREATE TABLE precedents (
  id     TEXT PRIMARY KEY,                -- "stj-sumula-297", "stf-sv-11"
  court  TEXT NOT NULL,                   -- STF | STJ | TST
  kind   TEXT NOT NULL,                   -- sumula | sv | oj | tema-rg | repetitivo
  number INTEGER NOT NULL,
  organ  TEXT,
  label  TEXT NOT NULL,
  text   TEXT NOT NULL,
  status TEXT NOT NULL,                   -- vigente | cancelada | revogada | superada | revisada
  date   TEXT,
  source TEXT
);
CREATE TABLE precedent_refs (
  precedent_id TEXT NOT NULL REFERENCES precedents(id),
  unit_id      TEXT NOT NULL,
  how          TEXT NOT NULL,             -- auto | manual | fonte
  PRIMARY KEY (precedent_id, unit_id)
);
CREATE INDEX precedent_refs_unit ON precedent_refs(unit_id);

-- Busca global (acentos ignorados; aspas = frase exata).
CREATE VIRTUAL TABLE search USING fts5(
  kind UNINDEXED,                         -- unit | precedent
  ref_id UNINDEXED,
  law_id UNINDEXED,
  label,
  text,
  tokenize = 'unicode61 remove_diacritics 2'
);

-- ===== Dados do usuário (no navegador: IndexedDB com o mesmo formato; na etapa 6, Postgres/Supabase) =====

CREATE TABLE user_progress (
  user_id TEXT NOT NULL,
  unit_id TEXT NOT NULL,                  -- normalmente o id do artigo
  read_at TEXT NOT NULL,
  PRIMARY KEY (user_id, unit_id)
);

-- Anotações, grifos, favoritos e marcação de "mais cobrado".
CREATE TABLE notes (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL,
  unit_id    TEXT NOT NULL,
  kind       TEXT NOT NULL,               -- note | highlight | favorite | hot
  color      TEXT,
  body       TEXT,
  start      INTEGER,                     -- grifo: intervalo em units.text
  "end"      INTEGER,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX notes_user_unit ON notes(user_id, unit_id);

CREATE TABLE cards (
  id           TEXT PRIMARY KEY,
  user_id      TEXT NOT NULL,
  type         TEXT NOT NULL,             -- cloze | front-back | precedent
  unit_id      TEXT,
  precedent_id TEXT,
  front        TEXT NOT NULL,
  back         TEXT NOT NULL,
  custom       INTEGER NOT NULL DEFAULT 0,
  -- estado do agendador (FSRS)
  due          TEXT,
  stability    REAL,
  difficulty   REAL,
  reps         INTEGER NOT NULL DEFAULT 0,
  lapses       INTEGER NOT NULL DEFAULT 0,
  created_at   TEXT NOT NULL,
  updated_at   TEXT NOT NULL
);
CREATE TABLE reviews (
  id         TEXT PRIMARY KEY,
  card_id    TEXT NOT NULL REFERENCES cards(id),
  user_id    TEXT NOT NULL,
  at         TEXT NOT NULL,
  rating     INTEGER NOT NULL,            -- 1 errei · 2 difícil · 3 bom · 4 fácil
  elapsed_ms INTEGER
);

CREATE TABLE questions (
  id           TEXT PRIMARY KEY,
  user_id      TEXT,                      -- NULL = gerada automaticamente
  source       TEXT NOT NULL,             -- auto | user | ai
  type         TEXT NOT NULL,             -- ce | mc | dp | sum | link | discursiva
  stem         TEXT NOT NULL,
  options      TEXT,                      -- JSON
  answer       TEXT NOT NULL,
  explanation  TEXT,
  unit_id      TEXT,
  precedent_id TEXT,
  banca        TEXT,
  ano          INTEGER,
  cargo        TEXT,
  created_at   TEXT NOT NULL
);
CREATE TABLE answers (
  id          TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL,
  question_id TEXT NOT NULL REFERENCES questions(id),
  exam_id     TEXT,                       -- simulado
  at          TEXT NOT NULL,
  choice      TEXT NOT NULL,
  correct     INTEGER NOT NULL,
  time_ms     INTEGER
);
