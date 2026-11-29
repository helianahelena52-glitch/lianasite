// Verifica a ordem de artigos, parágrafos e incisos de cada lei em data/laws.
import { readFileSync, readdirSync } from 'node:fs';
import { romanToInt } from '../../src/core/text';
const num = (k: string) => { const m = /^(\d+)(?:-([A-Z]+))?/.exec(k)!; return +m[1] + (m[2] ? (m[2].charCodeAt(0) - 64) / 100 : 0); };
for (const f of readdirSync('data/laws').filter(f => f.endsWith('.json'))) {
  const law = JSON.parse(readFileSync('data/laws/' + f, 'utf8'));
  const probs: string[] = [];
  let prev: any = null;
  for (const a of law.items.filter((x: any) => x.t === 'a')) {
    if (prev && prev.ns === a.ns && num(a.n.replace(/\./g, '')) <= num(prev.n.replace(/\./g, ''))) probs.push(`ordem art: ${prev.label} → ${a.label}`);
    prev = a;
    const chk = (list: any[], where: string) => { let p = 0; for (const i of list) { const v = romanToInt(i.n.split('-')[0]) + (i.n.includes('-') ? 0.5 : 0); if (v <= p) probs.push(`ordem inc: ${a.label} ${where} ${i.n}`); p = v; } };
    chk(a.inc, 'caput');
    let pp = 0;
    for (const p of a.par) { if (p.n !== 'pu') { const v = num(p.n); if (v <= pp) probs.push(`ordem §: ${a.label} § ${p.n}`); pp = v; } chk(p.inc, p.label); }
  }
  console.log(f, probs.length, 'problemas'); console.log(probs.slice(0, 15).join('\n'));
}
