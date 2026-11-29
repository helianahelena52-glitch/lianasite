// Gera tests/refs.cases.ts a partir de "lei|art|par|inc|texto", com a saída ATUAL do motor.
// Use só depois de conferir manualmente cada resultado (npx tsx scripts/try-cases.ts …).
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { recognizer } from '../../src/core/refs';
import { resolve, makeRepo } from '../../src/core/resolve';
import { indexLaw } from '../../src/core/parser';
import { CATALOG } from '../../src/core/catalog';
import { fmtItem } from '../../tests/helpers';
const laws = readdirSync('data/laws').map(f => indexLaw(JSON.parse(readFileSync('data/laws/' + f, 'utf8'))));
const have = new Set(laws.map(l => l.id));
const repo = makeRepo(laws, CATALOG);
const rows = readFileSync(process.argv[2], 'utf8').trim().split('\n').map(l => l.split('|'));
const cases = rows.map(([law, art, par, inc, text]) => {
  const ns = art.startsWith('ADCT') ? 'ADCT' : '';
  const ctx = { law, art, ns, par: par || null, inc: inc || null };
  const items = recognizer().scan(text).flatMap(s => s.items);
  const c: any = { law, art, ...(par ? { par } : {}), ...(inc ? { inc } : {}), text, items: items.map(fmtItem) };
  if (have.has(law) || items.some(it => it.law?.id && have.has(it.law.id))) c.targets = items.map(it => { const t = resolve(it, ctx, repo); return t.ok ? t.unitId : '!' + t.reason; });
  return c;
});
writeFileSync('tests/refs.cases.ts', `/**
 * Frases reais de leis (CDC, CF, CPC, CC, CP, CPP, ECA, LIA, Lei 9.099…) com a resposta esperada.
 * - items: o que o reconhecedor deve extrair (forma compacta, ver tests/helpers.ts)
 * - targets: o dispositivo resolvido nas leis de data/laws ("!motivo" quando não resolve)
 * Cada linha foi conferida manualmente contra o texto oficial.
 */
export interface RefCase { law: string; art: string; par?: string; inc?: string; text: string; items: string[]; targets?: string[]; known?: string }

export const CASES: RefCase[] = ${JSON.stringify(cases, null, 1).replace(/\n {2,}/g, ' ').replace(/\n \}/g, ' }')};
`);
console.log(cases.length, 'casos,', cases.reduce((n, c) => n + c.items.length, 0), 'itens');
