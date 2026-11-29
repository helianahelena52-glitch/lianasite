import { recognizer } from '../../src/core/refs';
for (const t of process.argv.slice(2)) {
  const d = recognizer().debug(t);
  console.log('»', t);
  d.spans.forEach((s, k) => console.log('  ', JSON.stringify(t.slice(s.start, s.end)), '→', JSON.stringify(s.items), '\n     ', d.toks[k].join(' | ')));
}
