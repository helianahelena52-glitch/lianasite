/**
 * Sincronização por registros: o estado do usuário vira uma lista de registros (tipo, chave, valor).
 * Cada registro é a unidade de conflito: entre aparelhos, vence a alteração mais recente de cada um.
 * Valor `null` = registro apagado.
 */
import type { UserState } from '../../lib/store';

export type Kind =
  | 'read' | 'bulk' | 'note' | 'fav' | 'hot' | 'hl' | 'card' | 'cardEdit' | 'custom' | 'suspended' | 'err' | 'myq' | 'answer' | 'last' | 'settings';

export interface Rec { kind: Kind; key: string; value: unknown | null }

type MapKind = Exclude<Kind, 'answer' | 'last' | 'settings'>;
const MAPS: Record<MapKind, keyof UserState> = {
  read: 'read', bulk: 'bulk', note: 'notes', fav: 'fav', hot: 'hot', hl: 'hl', card: 'cards',
  cardEdit: 'cardEdits', custom: 'custom', suspended: 'suspended', err: 'errs', myq: 'myQuestions',
};

export const recId = (r: Pick<Rec, 'kind' | 'key'>) => `${r.kind}\u0001${r.key}`;
const answerKey = (a: UserState['answers'][number]) => `${a.at}|${a.key}`;

/** Todos os registros do estado. */
export function toRecords(s: UserState): Map<string, Rec> {
  const out = new Map<string, Rec>();
  const add = (kind: Kind, key: string, value: unknown) => out.set(recId({ kind, key }), { kind, key, value });
  for (const [kind, field] of Object.entries(MAPS) as [MapKind, keyof UserState][])
    for (const [key, value] of Object.entries((s[field] ?? {}) as Record<string, unknown>)) add(kind, key, value);
  for (const a of s.answers ?? []) add('answer', answerKey(a), a);
  if (s.last) add('last', 'last', s.last);
  add('settings', 'settings', s.settings);
  return out;
}

const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);

/** O que mudou entre dois estados (incluídos, alterados e apagados). */
export function diffStates(prev: UserState, next: UserState): Rec[] {
  const a = toRecords(prev), b = toRecords(next);
  const out: Rec[] = [];
  for (const [id, r] of b) if (!a.has(id) || !same(a.get(id)!.value, r.value)) out.push(r);
  for (const [id, r] of a) if (!b.has(id) && r.kind !== 'answer') out.push({ ...r, value: null });
  return out;
}

/** Aplica registros vindos de outro aparelho. */
export function applyRecords(s: UserState, recs: Rec[]): UserState {
  if (!recs.length) return s;
  const next: UserState = { ...s };
  const touched = new Set<keyof UserState>();
  const answers = new Map((s.answers ?? []).map((a) => [answerKey(a), a]));
  for (const r of recs) {
    if (r.kind === 'answer') {
      if (r.value) answers.set(r.key, r.value as UserState['answers'][number]);
      else answers.delete(r.key);
      touched.add('answers');
    } else if (r.kind === 'last') next.last = (r.value ?? undefined) as UserState['last'];
    else if (r.kind === 'settings') {
      if (r.value) next.settings = { ...s.settings, ...(r.value as UserState['settings']) };
    } else {
      const f = MAPS[r.kind];
      if (!f) continue;
      if (!touched.has(f)) {
        (next as unknown as Record<string, unknown>)[f] = { ...(s[f] as object) };
        touched.add(f);
      }
      const m = (next as unknown as Record<string, Record<string, unknown>>)[f];
      if (r.value == null) delete m[r.key];
      else m[r.key] = r.value;
    }
  }
  if (touched.has('answers')) next.answers = [...answers.values()].sort((x, y) => x.at.localeCompare(y.at)).slice(-5000);
  return next;
}
