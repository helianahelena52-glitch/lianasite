/** Monta data/vademecum.sqlite a partir de data/ (npm run db:build). */
import { buildDatabase } from '../src/db/build';

const out = process.argv[2] ?? 'data/vademecum.sqlite';
const t0 = Date.now();
const s = buildDatabase('data', out);
console.log(`${out}: ${s.laws} leis, ${s.units} dispositivos, ${s.refs} remissões (${((100 * s.refsResolved) / s.refs).toFixed(1)}% resolvidas), ` +
  `${s.precedents} enunciados de jurisprudência ligados a ${s.precedentRefs} dispositivos, ${s.history} alterações no histórico — ${Date.now() - t0} ms`);
