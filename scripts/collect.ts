/**
 * Coleta de leis do Planalto.
 *
 *   npm run collect                     # todas as leis do catálogo
 *   npm run collect -- cdc cf88         # só algumas
 *   npm run collect -- --offline cdc    # reprocessa o HTML já baixado em data/raw
 *
 * Saída:
 *   data/raw/<id>.htm        HTML original (não versionado)
 *   data/laws/<id>.json      lei estruturada
 *   data/history/<id>.json   histórico: o que mudou em cada dispositivo desde a coleta anterior
 *   data/manifest.json       resumo do acervo (datas de verificação e de atualização)
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { CATALOG } from '../src/core/catalog';
import { diffUnits, type HistoryEntry } from '../src/core/history';
import { lawHeader } from '../src/core/meta';
import { countUnits, PARSER_VERSION } from '../src/core/parser';
import type { ParsedLaw } from '../src/core/types';
import { flattenLaw } from '../src/core/units';
import { fetchBytes, lawFromHtmlBytes, serializeLaw } from '../src/collect/planalto';

const args = process.argv.slice(2);
const offline = args.includes('--offline');
const ids = args.filter((a) => !a.startsWith('--'));
const list = ids.length ? CATALOG.filter((c) => ids.includes(c.id)) : CATALOG;
for (const d of ['data/raw', 'data/laws', 'data/history']) mkdirSync(d, { recursive: true });

const now = new Date().toISOString();
const today = now.slice(0, 10);
type Stored = ParsedLaw & { collectedAt?: string; updatedAt?: string; parserVersion?: number };
const readJson = <T>(f: string, d: T): T => (existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : d);

let fail = 0;
let changedLaws = 0;
for (const meta of list) {
  const raw = `data/raw/${meta.id}.htm`;
  const out = `data/laws/${meta.id}.json`;
  try {
    let bytes: Uint8Array;
    if (offline) bytes = new Uint8Array(readFileSync(raw));
    else {
      bytes = await fetchBytes(meta.url);
      writeFileSync(raw, bytes);
      await new Promise((r) => setTimeout(r, 800)); // gentileza com o servidor
    }
    const law = lawFromHtmlBytes(bytes, meta);
    if (law.arts.length < 3) throw new Error(`só ${law.arts.length} artigos reconhecidos — página mudou?`);

    const prev = readJson<Stored | null>(out, null);
    let updatedAt = prev?.updatedAt ?? prev?.collectedAt ?? now;
    let note = '';
    if (prev && prev.parserVersion !== PARSER_VERSION) note = `  (parser v${prev.parserVersion ?? 1} → v${PARSER_VERSION}: histórico não comparado)`;
    else if (prev) {
      const changes = diffUnits(flattenLaw(prev), flattenLaw(law));
      if (changes.length) {
        const hist = readJson<HistoryEntry[]>(`data/history/${meta.id}.json`, []);
        hist.push({ date: today, changes });
        writeFileSync(`data/history/${meta.id}.json`, JSON.stringify(hist, null, 1));
        updatedAt = now;
        changedLaws++;
        note = `  ${changes.length} dispositivo(s) alterado(s)`;
      }
    }
    writeFileSync(out, JSON.stringify({ ...serializeLaw(law), urn: meta.urn ?? lawHeader(law).urn, parserVersion: PARSER_VERSION, collectedAt: offline ? prev?.collectedAt ?? now : now, updatedAt }));
    console.log(`✓ ${meta.id.padEnd(8)} ${String(law.arts.length).padStart(5)} artigos ${String(countUnits(law)).padStart(6)} dispositivos${law.dup ? `  ${law.dup} versões antigas descartadas` : ''}${note}`);
  } catch (e) {
    fail++;
    console.error(`✗ ${meta.id}: ${(e as Error).message}`);
  }
}

// Manifesto do acervo inteiro (não só do que foi coletado agora).
const manifest = CATALOG.filter((c) => existsSync(`data/laws/${c.id}.json`)).map((c) => {
  const l = readJson<Stored>(`data/laws/${c.id}.json`, {} as Stored);
  const h = lawHeader(l);
  return { id: c.id, short: c.short, title: c.title, group: c.group, url: c.url, urn: l.urn, date: h.date, ementa: h.ementa,
    arts: l.items.filter((x) => x.t === 'a').length, units: countUnits(l), collectedAt: l.collectedAt, updatedAt: l.updatedAt };
});
writeFileSync('data/manifest.json', JSON.stringify(manifest, null, 1));
console.log(`\n${list.length - fail} de ${list.length} leis coletadas; ${changedLaws} com alterações.`);
if (fail) process.exitCode = 1;
