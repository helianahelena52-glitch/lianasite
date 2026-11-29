/**
 * Histórico de alterações: compara duas coletas da mesma lei, dispositivo a dispositivo (pelo id estável),
 * e gera um diff por palavras para exibir no leitor.
 */
import type { Unit } from './units';

export type ChangeType = 'added' | 'removed' | 'changed';

export interface UnitChange {
  unitId: string;
  artKey: string;
  type: ChangeType;
  before?: string;
  after?: string;
  notesBefore?: string[];
  notesAfter?: string[];
}

export interface HistoryEntry {
  /** Data da coleta que detectou a mudança (AAAA-MM-DD). */
  date: string;
  changes: UnitChange[];
}

const same = (a: string[] = [], b: string[] = []) => a.length === b.length && a.every((x, i) => x === b[i]);

export function diffUnits(before: Unit[], after: Unit[]): UnitChange[] {
  const old = new Map(before.map((u) => [u.id, u]));
  const now = new Map(after.map((u) => [u.id, u]));
  const out: UnitChange[] = [];
  for (const u of after) {
    const o = old.get(u.id);
    if (!o) out.push({ unitId: u.id, artKey: u.artKey, type: 'added', after: u.text, notesAfter: u.notes });
    else if (o.text !== u.text || !same(o.notes, u.notes))
      out.push({ unitId: u.id, artKey: u.artKey, type: 'changed', before: o.text, after: u.text, notesBefore: o.notes, notesAfter: u.notes });
  }
  for (const o of before) if (!now.has(o.id)) out.push({ unitId: o.id, artKey: o.artKey, type: 'removed', before: o.text, notesBefore: o.notes });
  return out;
}

export type DiffPart = { t: '=' | '+' | '-'; s: string };

/** Diff por palavras (LCS). Bom para dispositivos (no máximo alguns milhares de palavras). */
export function wordDiff(a: string, b: string): DiffPart[] {
  const A = a.split(/(\s+)/).filter(Boolean);
  const B = b.split(/(\s+)/).filter(Boolean);
  const n = A.length, m = B.length;
  if (n * m > 4_000_000) return [{ t: '-', s: a }, { t: '+', s: b }];
  const L: Uint32Array[] = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = A[i] === B[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const out: DiffPart[] = [];
  const push = (t: DiffPart['t'], s: string) => {
    const last = out[out.length - 1];
    if (last && last.t === t) last.s += s;
    else out.push({ t, s });
  };
  let i = 0, j = 0;
  while (i < n && j < m) {
    if (A[i] === B[j]) { push('=', A[i]); i++; j++; }
    else if (L[i + 1][j] >= L[i][j + 1]) push('-', A[i++]);
    else push('+', B[j++]);
  }
  while (i < n) push('-', A[i++]);
  while (j < m) push('+', B[j++]);
  return out;
}
