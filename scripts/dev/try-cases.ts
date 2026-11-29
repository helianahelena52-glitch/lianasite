import { readFileSync, readdirSync } from 'node:fs';
import { recognizer } from '../../src/core/refs';
import { resolve, makeRepo } from '../../src/core/resolve';
import { indexLaw } from '../../src/core/parser';
import { CATALOG } from '../../src/core/catalog';
import { fmtItem } from '../../tests/helpers';
const laws = readdirSync('data/laws').map(f => indexLaw(JSON.parse(readFileSync('data/laws/' + f, 'utf8'))));
const repo = makeRepo(laws, CATALOG);
const lines = readFileSync(process.argv[2], 'utf8').trim().split('\n');
lines.forEach((l, n) => {
  const [law, art, par, text] = l.split('|');
  const items = recognizer().scan(text).flatMap(s => s.items.map(it => ({ it, sp: text.slice(s.start, s.end) })));
  console.log(`#${n + 1} ${law} ${art} ${par}`);
  for (const { it, sp } of items) {
    const t = resolve(it, { law, art, par: par || null, ns: art.startsWith('ADCT') ? 'ADCT' : '' }, repo);
    console.log(`   ${fmtItem(it).padEnd(28)} ${t.ok ? t.unitId : '!' + t.reason + ' ' + t.label}   «${sp}»`);
  }
});
