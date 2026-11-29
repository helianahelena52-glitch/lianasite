import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { CATALOG, catalogById } from '../src/core/catalog';
import { indexLaw, parseLaw } from '../src/core/parser';
import { makeRepo } from '../src/core/resolve';
import type { IndexedLaw, ParsedLaw } from '../src/core/types';

const ROOT = join(import.meta.dirname, '..');

/** Leis coletadas (data/laws/*.json). */
export function loadCollected(): IndexedLaw[] {
  const dir = join(ROOT, 'data/laws');
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .map((f) => indexLaw(JSON.parse(readFileSync(join(dir, f), 'utf8')) as ParsedLaw));
}

export const collectedRepo = () => makeRepo(loadCollected(), CATALOG);

export const fixture = (name: string) => readFileSync(join(ROOT, 'tests/fixtures', name), 'utf8');

/** Trechos de demonstração do protótipo (CF, CDC e CPC parciais). */
export function seedLaws(): IndexedLaw[] {
  return [
    ['cf88', 'cf88-trecho.txt'],
    ['cdc', 'cdc-trecho.txt'],
    ['cpc', 'cpc-trecho.txt'],
  ].map(([id, f]) => indexLaw(parseLaw(fixture(f), catalogById(id)!)));
}
