/** Leitura dos dados estáticos no build (server components). */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { SiteCatalogEntry, SiteChunk, SiteLawIndex, SitePrecedent } from '@/src/site/types';

const DIR = join(process.cwd(), 'public', 'data');
const read = <T,>(rel: string): T => JSON.parse(readFileSync(join(DIR, rel), 'utf8')) as T;

export const getCatalog = () => read<SiteCatalogEntry[]>('catalog.json');
export const getLawIndex = (id: string) => read<SiteLawIndex>(`laws/${id}/index.json`);
export const getChunk = (id: string, k: number) => read<SiteChunk>(`laws/${id}/${k}.json`);
export const getJuris = () => read<SitePrecedent[]>('juris.json');

export const GROUPS: Record<string, string> = { constituicao: 'Constituição', codigo: 'Códigos', estatuto: 'Estatutos', lei: 'Leis' };

export function fmtDate(iso?: string): string {
  if (!iso) return '—';
  const [y, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
}
