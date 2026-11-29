import { readFileSync } from 'node:fs';
import { DOMParser } from 'linkedom';
import { decodePage, htmlToText, preparePlanaltoHtml } from '../../src/core/html';
import { parseLaw, indexLaw } from '../../src/core/parser';
import { catalogById } from '../../src/core/catalog';
const [file, id, keys] = process.argv.slice(2);
const html = preparePlanaltoHtml(decodePage(readFileSync(file)));
const law = indexLaw(parseLaw(htmlToText(new DOMParser().parseFromString(html, 'text/html') as any), catalogById(id)!));
for (const k of keys.split(',')) {
  const a = law.artMap[k]; if (!a) { console.log('NO', k); continue; }
  console.log(`== ${a.label} ${a.text.slice(0, 70)} | notes ${a.notes.length}${a.quote ? ' | quote ' + a.quote.length : ''}`);
  const inc = (l: any[], ind: string) => l.forEach(i => { console.log(ind + i.n + ' - ' + i.text.slice(0, 60)); i.al.forEach((x: any) => console.log(ind + '   ' + x.n + ') ' + x.text.slice(0, 50))); });
  inc(a.inc, '  ');
  a.par.forEach(p => { console.log('  ' + p.label + ' ' + p.text.slice(0, 60)); inc(p.inc, '    '); });
}
