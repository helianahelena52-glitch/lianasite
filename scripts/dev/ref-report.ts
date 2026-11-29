/**
 * Relatório de qualidade do motor de remissões sobre todas as leis de data/laws.
 *
 *   npx tsx scripts/dev/ref-report.ts            # resumo + falhas (exceto "lei fora do acervo")
 *   npx tsx scripts/dev/ref-report.ts fail 200   # mostra até 200 falhas
 *   npx tsx scripts/dev/ref-report.ts all        # lista todos os trechos reconhecidos
 */
import { readFileSync, readdirSync } from 'node:fs';
import { CATALOG } from '../../src/core/catalog';
import { indexLaw } from '../../src/core/parser';
import { recognizer } from '../../src/core/refs';
import { makeRepo, resolve } from '../../src/core/resolve';
import type { Artigo, IndexedLaw } from '../../src/core/types';

const laws: IndexedLaw[] = readdirSync('data/laws').filter((f) => f.endsWith('.json')).map((f) => indexLaw(JSON.parse(readFileSync('data/laws/' + f, 'utf8'))));
const repo = makeRepo(laws, CATALOG);
const mode = process.argv[2] || 'fail';
const limit = +(process.argv[3] || 80);
const stats: Record<string, number> = {};
const perLaw: Record<string, { ok: number; bad: number }> = {};
const out: string[] = [];

function* unitsOf(a: Artigo) {
  yield { par: null as string | null, inc: null as string | null, text: a.text };
  for (const x of a.al ?? []) yield { par: null, inc: null, text: x.text };
  for (const p of a.par) for (const x of p.al ?? []) yield { par: p.n, inc: null, text: x.text };
  for (const i of a.inc) { yield { par: null, inc: i.n, text: i.text }; for (const x of i.al) yield { par: null, inc: i.n, text: x.text }; }
  for (const p of a.par) { yield { par: p.n, inc: null, text: p.text }; for (const i of p.inc) { yield { par: p.n, inc: i.n, text: i.text }; for (const x of i.al) yield { par: p.n, inc: i.n, text: x.text }; } }
}

for (const law of laws) {
  const pl = (perLaw[law.id] = { ok: 0, bad: 0 });
  for (const a of law.arts) for (const u of unitsOf(a)) {
    for (const sp of recognizer().scan(u.text)) {
      for (const it of sp.items) {
        const t = resolve(it, { law: law.id, art: a.key, ns: a.ns, par: u.par, inc: u.inc }, repo);
        const k = t.ok ? (t.lawId === law.id ? 'ok-internal' : 'ok-external') : t.reason;
        stats[k] = (stats[k] || 0) + 1;
        if (t.ok) pl.ok++;
        else if (t.reason !== 'law-not-in-collection') pl.bad++;
        if (mode === 'fail' && !t.ok && t.reason !== 'law-not-in-collection')
          out.push(`${law.id} ${a.key}${u.par ? ' §' + u.par : ''}: «${u.text.slice(Math.max(0, sp.start - 30), sp.end + 10)}» → ${t.reason} ${t.label}`);
      }
      if (mode === 'all') out.push(`${law.id}|${a.key}|${u.par ?? ''}|${u.text.slice(sp.start, sp.end)}`);
    }
  }
}
const ok = (stats['ok-internal'] || 0) + (stats['ok-external'] || 0);
const bad = Object.entries(stats).filter(([k]) => !k.startsWith('ok') && k !== 'law-not-in-collection').reduce((n, [, v]) => n + v, 0);
console.log(stats);
console.log(`Resolvidas: ${ok} de ${ok + bad} remissões para leis do acervo (${((100 * ok) / (ok + bad || 1)).toFixed(1)}%).`);
if (mode !== 'all') console.log(Object.entries(perLaw).map(([id, v]) => `${id}: ${v.ok}/${v.ok + v.bad}`).join('  '));
console.log(out.slice(0, limit).join('\n'));
