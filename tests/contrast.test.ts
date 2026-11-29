import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/** Contraste WCAG AA (4,5:1 para texto normal) dos pares de cor usados no site, nos dois temas. */
const css = readFileSync(join(import.meta.dirname, '..', 'app/globals.css'), 'utf8');

function tokens(block: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of block.matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6})/g)) out[m[1]] = m[2];
  return out;
}
const light = tokens(css.slice(css.indexOf(':root {'), css.indexOf('}', css.indexOf(':root {'))));
const darkStart = css.indexOf(':root[data-theme="dark"] {');
const dark = tokens(css.slice(darkStart, css.indexOf('}', darkStart)));

const lum = (hex: string) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const ratio = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

// [texto, fundo]
const PAIRS: [string, string][] = [
  ['ink', 'bg'], ['ink', 'paper'], ['mut', 'bg'], ['mut', 'paper'], ['mut', 'refs'],
  ['ref', 'paper'], ['ref', 'refs'], ['ref', 'bg'], ['acc', 'paper'], ['acc', 'bg'], ['acc', 'accs'],
  ['ok', 'oks'], ['warn', 'warns'], ['onb', 'bind'], ['onb', 'bind2'], ['ink', 'warns'], ['ink', 'accs'],
  ['on-acc', 'acc'], ['ink', 'hl-yellow'], ['ink', 'hl-green'], ['ink', 'hl-blue'], ['ink', 'hl-pink'],
];

describe.each([['claro', light], ['escuro', dark]] as const)('contraste AA — tema %s', (_, t) => {
  it.each(PAIRS)('%s sobre %s ≥ 4,5:1', (fg, bg) => {
    expect(t[fg], fg).toBeDefined();
    expect(t[bg], bg).toBeDefined();
    expect(ratio(t[fg], t[bg])).toBeGreaterThanOrEqual(4.5);
  });
  it('cor dos gráficos ≥ 3:1 contra o fundo (elementos gráficos)', () => {
    expect(ratio(t.chart, t.paper)).toBeGreaterThanOrEqual(3);
    expect(ratio(t.chart, t.bg)).toBeGreaterThanOrEqual(3);
  });
  it('texto branco dos botões sobre bind2', () => expect(ratio('#ffffff', t.bind2)).toBeGreaterThanOrEqual(4.5));
});
