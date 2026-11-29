/**
 * Monta o banco SQLite a partir de data/: leis, dispositivos, sumário, remissões pré-calculadas,
 * histórico e jurisprudência (com ligação automática aos artigos + curadoria).
 */
import { existsSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { CATALOG, catalogById } from '../core/catalog';
import type { HistoryEntry } from '../core/history';
import { lawHeader } from '../core/meta';
import { indexLaw } from '../core/parser';
import { computeLawRefs } from '../core/precompute';
import { makeRepo } from '../core/resolve';
import type { IndexedLaw, ParsedLaw } from '../core/types';
import { flattenLaw } from '../core/units';
import { autoLink, mergeRefs, precedentLabel, type Precedent } from '../juris/precedents';

export interface BuildStats {
  laws: number;
  units: number;
  refs: number;
  refsResolved: number;
  precedents: number;
  precedentRefs: number;
  history: number;
}

type CollectedLaw = ParsedLaw & { collectedAt?: string; updatedAt?: string };

export function loadLaws(dataDir: string): (IndexedLaw & { collectedAt?: string; updatedAt?: string })[] {
  const dir = join(dataDir, 'laws');
  return readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .sort()
    .map((f) => {
      const raw = JSON.parse(readFileSync(join(dir, f), 'utf8')) as CollectedLaw;
      // Metadados do catálogo podem ter mudado depois da coleta (nome curto, URL…): o catálogo vence.
      const meta = catalogById(raw.id);
      return indexLaw(meta ? { ...raw, ...meta } : raw);
    });
}

export function loadPrecedents(dataDir: string): Precedent[] {
  const dir = join(dataDir, 'precedents');
  if (!existsSync(dir)) return [];
  const byId = new Map<string, Precedent>();
  let links: Record<string, string[]> = {};
  for (const f of readdirSync(dir).filter((f) => f.endsWith('.json')).sort()) {
    const data = JSON.parse(readFileSync(join(dir, f), 'utf8'));
    if (f === 'links.json') {
      links = data;
      continue;
    }
    for (const p of data as Precedent[]) {
      const prev = byId.get(p.id);
      byId.set(p.id, prev ? { ...prev, ...p, text: p.text || prev.text, refs: mergeRefs(prev.refs, p.refs ?? []) } : { ...p, refs: p.refs ?? [] });
    }
  }
  for (const [id, units] of Object.entries(links)) {
    const p = byId.get(id);
    if (p) p.refs = mergeRefs(p.refs, units.map((unit) => ({ unit, how: 'manual' as const })));
  }
  return [...byId.values()];
}

export function buildDatabase(dataDir: string, outFile: string): BuildStats {
  if (existsSync(outFile)) rmSync(outFile);
  const db = new DatabaseSync(outFile);
  db.exec(readFileSync(join(import.meta.dirname, 'schema.sql'), 'utf8'));
  db.exec('PRAGMA journal_mode = OFF; PRAGMA synchronous = OFF;');
  const laws = loadLaws(dataDir);
  const repo = makeRepo(laws, CATALOG);
  const stats: BuildStats = { laws: 0, units: 0, refs: 0, refsResolved: 0, precedents: 0, precedentRefs: 0, history: 0 };
  const known = new Set<string>();

  const insLaw = db.prepare('INSERT INTO laws VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)');
  const insHead = db.prepare('INSERT INTO headings VALUES (?,?,?,?)');
  const insUnit = db.prepare('INSERT INTO units VALUES (?,?,?,?,?,?,?,?,?,?,?,?)');
  const insRef = db.prepare('INSERT INTO refs VALUES (?,?,?,?,?,?,?,?)');
  const insHist = db.prepare('INSERT INTO unit_history VALUES (?,?,?,?,?,?,?,?)');
  const insSearch = db.prepare('INSERT INTO search VALUES (?,?,?,?,?)');

  db.exec('BEGIN');
  for (const law of laws) {
    const units = flattenLaw(law);
    const h = lawHeader(law);
    insLaw.run(law.id, law.short, law.title, law.kind, law.number, h.date ?? null, h.ementa ?? null, law.urn ?? h.urn ?? null, law.url, law.group ?? null,
      law.collectedAt ?? null, law.updatedAt ?? law.collectedAt ?? null, law.arts.length, units.length);
    law.items.forEach((x, i) => {
      if (x.t === 'h') insHead.run(law.id, i, x.lv, x.text);
    });
    for (const u of units) {
      insUnit.run(u.id, u.lawId, u.artKey, u.kind, u.label, u.cite, u.text, JSON.stringify(u.notes), u.ord, u.parentId, JSON.stringify(u.path), u.revoked ? 1 : 0);
      if (u.text && !u.revoked) insSearch.run('unit', u.id, u.lawId, u.cite, u.text);
      known.add(u.id);
    }
    for (const r of computeLawRefs(law, repo, units)) {
      insRef.run(r.src, r.start, r.end, r.snippet, r.dst, r.dstLaw, r.label, r.reason);
      stats.refs++;
      if (r.dst) stats.refsResolved++;
    }
    const hf = join(dataDir, 'history', law.id + '.json');
    if (existsSync(hf)) {
      for (const e of JSON.parse(readFileSync(hf, 'utf8')) as HistoryEntry[])
        for (const c of e.changes) {
          insHist.run(c.unitId, law.id, e.date, c.type, c.before ?? null, c.after ?? null, c.notesBefore ? JSON.stringify(c.notesBefore) : null, c.notesAfter ? JSON.stringify(c.notesAfter) : null);
          stats.history++;
        }
    }
    stats.laws++;
    stats.units += units.length;
  }

  const insPrec = db.prepare('INSERT INTO precedents VALUES (?,?,?,?,?,?,?,?,?,?)');
  const insPrecRef = db.prepare('INSERT OR IGNORE INTO precedent_refs VALUES (?,?,?)');
  for (const p of loadPrecedents(dataDir)) {
    const label = precedentLabel(p);
    insPrec.run(p.id, p.court, p.kind, p.number, p.organ ?? null, label, p.text, p.status, p.date ?? null, p.source ?? null);
    insSearch.run('precedent', p.id, null, label, p.text);
    for (const r of mergeRefs(p.refs, autoLink(p, repo))) {
      // Ligação a dispositivo inexistente (curadoria desatualizada) é descartada com aviso.
      if (!known.has(r.unit)) {
        console.warn(`aviso: ${p.id} → ${r.unit} não existe no acervo`);
        continue;
      }
      insPrecRef.run(p.id, r.unit, r.how);
      stats.precedentRefs++;
    }
    stats.precedents++;
  }
  db.exec('COMMIT');
  db.exec("INSERT INTO search(search) VALUES('optimize')");
  db.close();
  return stats;
}
