/**
 * Busca global (FTS5): acentos ignorados, "aspas" para frase exata, -palavra para excluir,
 * filtros lei:cdc / tipo:sumula / tribunal:stj.
 */
import type { DatabaseSync } from 'node:sqlite';

export interface SearchQuery {
  match: string;
  law?: string;
  kind?: 'unit' | 'precedent';
}

/** Converte o que a pessoa digitou numa expressão MATCH do FTS5. */
export function parseQuery(input: string): SearchQuery | null {
  const q: SearchQuery = { match: '' };
  const terms: string[] = [];
  const re = /(-?)"([^"]+)"|(\w+):(\S+)|(-?)([^\s"]+)/gu;
  let m: RegExpExecArray | null;
  while ((m = re.exec(input))) {
    if (m[2]) {
      const words = m[2].match(/[\p{L}\p{N}]+/gu);
      if (words) terms.push((m[1] ? 'NOT ' : '') + '"' + words.join(' ') + '"');
    } else if (m[3]) {
      const k = m[3].toLowerCase(), v = m[4].toLowerCase();
      if (k === 'lei') q.law = v;
      else if (k === 'tipo') q.kind = /sum|juris|prec/.test(v) ? 'precedent' : 'unit';
      else terms.push('"' + m[4] + '"');
    } else if (m[6]) {
      const words = m[6].match(/[\p{L}\p{N}]+/gu);
      if (!words) continue;
      const t = words.length > 1 ? '"' + words.join(' ') + '"' : words[0] + (words[0].length >= 4 ? '*' : '');
      terms.push((m[5] ? 'NOT ' : '') + t);
    }
  }
  // FTS5 não aceita NOT no início.
  const pos = terms.filter((t) => !t.startsWith('NOT '));
  const neg = terms.filter((t) => t.startsWith('NOT '));
  if (!pos.length) return null;
  q.match = [pos.join(' AND '), ...neg].join(' ');
  return q;
}

export interface SearchHit {
  kind: 'unit' | 'precedent';
  id: string;
  lawId: string | null;
  label: string;
  snippet: string;
}

export function search(db: DatabaseSync, input: string, limit = 50): SearchHit[] {
  const q = parseQuery(input);
  if (!q) return [];
  const where = ['search MATCH ?'];
  const params: (string | number)[] = [q.match];
  if (q.law) { where.push('law_id = ?'); params.push(q.law); }
  if (q.kind) { where.push('kind = ?'); params.push(q.kind); }
  params.push(limit);
  const rows = db.prepare(
    `SELECT kind, ref_id, law_id, label, snippet(search, 4, '[', ']', '…', 24) AS snip FROM search WHERE ${where.join(' AND ')} ORDER BY rank LIMIT ?`,
  ).all(...params) as { kind: 'unit' | 'precedent'; ref_id: string; law_id: string | null; label: string; snip: string }[];
  return rows.map((r) => ({ kind: r.kind, id: r.ref_id, lawId: r.law_id, label: r.label, snippet: r.snip }));
}
