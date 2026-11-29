'use client';
/** Dados de estudo no navegador: dispositivos por lei, sumário, jurisprudência e o escopo escolhido. */
import type { StudyPrecedent, StudyUnit } from '@/src/study/generate';
import type { SiteLawIndex, SitePrecedent } from '@/src/site/types';
import type { UserState } from './store';

const cache = new Map<string, Promise<unknown>>();
function get<T>(url: string): Promise<T> {
  if (!cache.has(url)) {
    const p = fetch(url).then((r) => {
      if (!r.ok) throw new Error(`Falha ao carregar ${url}`);
      return r.json();
    });
    p.catch(() => cache.delete(url));
    cache.set(url, p);
  }
  return cache.get(url) as Promise<T>;
}

export async function loadUnits(law: string): Promise<StudyUnit[]> {
  const rows = await get<[string, string, string, string, string][]>(`/data/study/${law}.json`);
  return rows.map(([id, art, cite, lead, text]) => ({ id, law, art, cite, lead: lead || undefined, text }));
}
export const loadIndex = (law: string) => get<SiteLawIndex>(`/data/laws/${law}/index.json`);
export async function loadPrecedents(): Promise<StudyPrecedent[]> {
  const all = await get<SitePrecedent[]>('/data/juris.json');
  return all.map(({ id, label, court, text, status, units }) => ({ id, label, court, text, status, units }));
}

/** "cdc:art18:p1:iI" → "cdc:art18" (id do artigo, usado em "lido" e "favorito"). */
export const articleOf = (unitId: string) => {
  const m = /^([a-z0-9_]+(?::adct)?:art[^:]+)/.exec(unitId);
  return m ? m[1] : unitId;
};

export interface Scope {
  /** id da lei, ou "juris" (só jurisprudência). */
  law: string;
  /** Índice do título/capítulo no sumário da lei (opcional). */
  heading?: number;
  onlyRead: boolean;
  onlyFav: boolean;
  onlyErr: boolean;
}

export const DEFAULT_SCOPE: Scope = { law: 'cdc', onlyRead: false, onlyFav: false, onlyErr: false };

export interface ScopeData {
  units: StudyUnit[];
  precs: StudyPrecedent[];
  /** Todos os dispositivos da lei (para distratores e ligações), mesmo fora do filtro. */
  pool: StudyUnit[];
  index: Map<string, StudyUnit>;
}

export async function resolveScope(sc: Scope, st: Pick<UserState, 'read' | 'fav' | 'hot' | 'errs'>): Promise<ScopeData> {
  const allPrecs = await loadPrecedents();
  if (sc.law === 'juris') {
    const precs = allPrecs.filter((p) => !sc.onlyErr || st.errs[p.id]);
    // Dispositivos ligados às súmulas (para a questão de ligação).
    const laws = [...new Set(allPrecs.flatMap((p) => p.units.map((u) => u.split(':')[0])))];
    const pool = (await Promise.all(laws.map(loadUnits))).flat();
    return { units: [], precs, pool, index: new Map(pool.map((u) => [u.id, u])) };
  }
  const pool = await loadUnits(sc.law);
  let units = pool;
  if (sc.heading != null) {
    const ix = await loadIndex(sc.law);
    const arts = new Set(ix.arts.filter((_, i) => ix.paths[i].includes(sc.heading!)).map((a) => a[0]));
    units = units.filter((u) => arts.has(u.art));
  }
  if (sc.onlyRead) units = units.filter((u) => st.read[articleOf(u.id)]);
  if (sc.onlyFav) units = units.filter((u) => st.fav[articleOf(u.id)] || st.fav[u.id] || st.hot[articleOf(u.id)]);
  if (sc.onlyErr) units = units.filter((u) => st.errs[u.id]);
  const ids = new Set(units.map((u) => u.id));
  const arts = new Set(units.map((u) => articleOf(u.id)));
  const precs = allPrecs.filter((p) => p.units.some((u) => ids.has(u) || arts.has(articleOf(u))) && (!sc.onlyErr || st.errs[p.id] || p.units.some((u) => ids.has(u))));
  return { units, precs, pool, index: new Map(pool.map((u) => [u.id, u])) };
}
