/**
 * Coleta de leis do Planalto.
 *
 *   npx tsx scripts/collect.ts                 # todas as leis do catálogo
 *   npx tsx scripts/collect.ts cdc cf88        # só algumas
 *   npx tsx scripts/collect.ts --offline cdc   # reprocessa o HTML já baixado em data/raw
 *
 * Saída: data/raw/<id>.htm (HTML original) e data/laws/<id>.json (lei estruturada).
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { CATALOG } from '../src/core/catalog';
import { countUnits } from '../src/core/parser';
import { fetchBytes, lawFromHtmlBytes, serializeLaw } from '../src/collect/planalto';

const args = process.argv.slice(2);
const offline = args.includes('--offline');
const ids = args.filter((a) => !a.startsWith('--'));
const list = ids.length ? CATALOG.filter((c) => ids.includes(c.id)) : CATALOG;
mkdirSync('data/raw', { recursive: true });
mkdirSync('data/laws', { recursive: true });

let fail = 0;
for (const meta of list) {
  const raw = `data/raw/${meta.id}.htm`;
  try {
    let bytes: Uint8Array;
    if (offline || (existsSync(raw) && args.includes('--cache'))) bytes = new Uint8Array(readFileSync(raw));
    else {
      bytes = await fetchBytes(meta.url);
      writeFileSync(raw, bytes);
    }
    const law = lawFromHtmlBytes(bytes, meta);
    if (law.arts.length < 3) throw new Error(`só ${law.arts.length} artigos reconhecidos — página mudou?`);
    writeFileSync(`data/laws/${meta.id}.json`, JSON.stringify({ ...serializeLaw(law), collectedAt: new Date().toISOString() }));
    console.log(`✓ ${meta.id.padEnd(8)} ${String(law.arts.length).padStart(5)} artigos ${String(countUnits(law)).padStart(6)} dispositivos  ${law.dup ? law.dup + ' versões antigas descartadas' : ''}`);
  } catch (e) {
    fail++;
    console.error(`✗ ${meta.id}: ${(e as Error).message}`);
  }
}
if (fail) process.exitCode = 1;
