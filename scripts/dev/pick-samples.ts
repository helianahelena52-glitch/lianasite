// Agrupa as remissões reais por "forma" e mostra um exemplo de cada, com a resolução atual.
import { readFileSync } from 'node:fs';
import { recognizer } from '../../src/core/refs';
const lines = readFileSync(process.argv[2], 'utf8').trim().split('\n').slice(1).filter(l => l.includes('|'));
const seen = new Map<string, string>();
for (const l of lines) {
  const [law, art, par, span] = l.split('|');
  const d = recognizer().debug(span);
  const sig = (d.toks[0] || []).map(t => t.split(':')[0]).filter(t => t !== 'conn').join(' ').replace(/(num|roman|letter)( \1)+/g, '$1+');
  if (!seen.has(sig)) seen.set(sig, `${law}|${art}|${par}|${span}`);
}
for (const [sig, ex] of seen) console.log(sig.padEnd(50), ex);
console.log(seen.size);
