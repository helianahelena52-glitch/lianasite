/**
 * Gera out/sw.js depois do `next build`: o service worker com a lista do "app shell" (páginas, JS, CSS,
 * ícones, catálogo e sumários das leis). O texto das leis é guardado conforme a leitura ou pelo botão
 * "Baixar para ler offline" (cache separado, que sobrevive às atualizações do site).
 */
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const OUT = 'out';
const files: string[] = [];
const walk = (d: string) => {
  for (const f of readdirSync(d)) {
    const p = join(d, f);
    if (statSync(p).isDirectory()) walk(p);
    else files.push('/' + relative(OUT, p).split(sep).join('/'));
  }
};
walk(OUT);

// Páginas das leis (com o 1º bloco embutido) e os dados ficam de fora: são guardados quando a pessoa
// abre a lei ou usa "Baixar para ler offline". Assim a instalação baixa só ~2 MB.
const shell = files.filter((f) => {
  if (f === '/sw.js' || f.startsWith('/lei/')) return false;
  if (f.startsWith('/data/')) return f === '/data/catalog.json' || f === '/data/juris.json';
  return /\.(html|txt|js|css|png|svg|webmanifest|ico|woff2?)$/.test(f);
  // O navegador pede "[id]" como "%5Bid%5D": a lista usa a mesma forma, senão o cache não reconhece o arquivo.
}).map((f) => f.replace(/\/index\.html$/, '/').replace(/\[/g, '%5B').replace(/\]/g, '%5D'));

const hash = createHash('sha256').update(readFileSync('scripts/sw.template.js'));
const onDisk = (f: string) => join(OUT, decodeURIComponent(f.endsWith('/') ? f + 'index.html' : f));
for (const f of shell.sort()) hash.update(f).update(readFileSync(onDisk(f)));
const version = hash.digest('hex').slice(0, 12);
const tpl = readFileSync('scripts/sw.template.js', 'utf8');
writeFileSync(join(OUT, 'sw.js'), tpl.replace('__VERSION__', version).replace('__SHELL__', JSON.stringify(shell)));
const kb = shell.reduce((n, f) => n + statSync(onDisk(f)).size, 0) / 1024;
console.log(`out/sw.js: versão ${version}, ${shell.length} arquivos no app shell (${(kb / 1024).toFixed(1)} MB)`);
