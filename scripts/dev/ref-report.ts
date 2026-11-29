/**
 * Relatório de qualidade do motor de remissões sobre todas as leis de data/laws
 * (usa o mesmo pré-cálculo que alimenta o banco).
 *
 *   npm run refs:report               # resumo + falhas (exceto "lei fora do acervo")
 *   npm run refs:report -- fail 200   # mostra até 200 falhas
 *   npm run refs:report -- all        # lista todos os trechos reconhecidos
 */
import { CATALOG } from '../../src/core/catalog';
import { computeLawRefs } from '../../src/core/precompute';
import { makeRepo } from '../../src/core/resolve';
import { flattenLaw } from '../../src/core/units';
import { loadLaws } from '../../src/db/build';

const laws = loadLaws('data');
const repo = makeRepo(laws, CATALOG);
const mode = process.argv[2] || 'fail';
const limit = +(process.argv[3] || 80);
const stats: Record<string, number> = {};
const perLaw: string[] = [];
const out: string[] = [];

for (const law of laws) {
  const units = flattenLaw(law);
  const text = new Map(units.map((u) => [u.id, u.text]));
  let ok = 0, bad = 0;
  for (const r of computeLawRefs(law, repo, units)) {
    const k = r.dst ? (r.dstLaw === law.id ? 'ok-internal' : 'ok-external') : r.reason!;
    stats[k] = (stats[k] || 0) + 1;
    if (r.dst) ok++;
    else if (r.reason !== 'law-not-in-collection') {
      bad++;
      const t = text.get(r.src)!;
      if (mode === 'fail') out.push(`${r.src}: «${t.slice(Math.max(0, r.start - 30), r.end + 10)}» → ${r.reason} ${r.label}`);
    }
    if (mode === 'all') out.push(`${r.src}|${r.snippet}|${r.dst ?? '!' + r.reason}`);
  }
  perLaw.push(`${law.id}: ${ok}/${ok + bad}`);
}
const ok = (stats['ok-internal'] || 0) + (stats['ok-external'] || 0);
const bad = Object.entries(stats).filter(([k]) => !k.startsWith('ok') && k !== 'law-not-in-collection').reduce((n, [, v]) => n + v, 0);
console.log(stats);
console.log(`Resolvidas: ${ok} de ${ok + bad} remissões para leis do acervo (${((100 * ok) / (ok + bad || 1)).toFixed(1)}%); ${stats['law-not-in-collection'] ?? 0} apontam para leis fora do acervo.`);
if (mode !== 'all') console.log(perLaw.join('  '));
console.log(out.slice(0, limit).join('\n'));
