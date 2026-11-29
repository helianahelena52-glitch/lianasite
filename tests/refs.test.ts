import { describe, expect, it } from 'vitest';
import { createRecognizer, scanRefs } from '../src/core/refs';
import { resolve } from '../src/core/resolve';
import { CATALOG } from '../src/core/catalog';
import { fmtItem } from './helpers';
import { collectedRepo, loadCollected } from './load';
import { CASES } from './refs.cases';

const items = (t: string) => scanRefs(t).flatMap((s) => s.items.map(fmtItem));
const repo = collectedRepo();
const have = new Set(loadCollected().map((l) => l.id));

describe(`frases reais de leis (${CASES.length} casos)`, () => {
  it('a suíte tem pelo menos 80 frases', () => expect(CASES.length).toBeGreaterThanOrEqual(80));

  for (const [n, c] of CASES.entries()) {
    const name = `#${n + 1} ${c.law} art. ${c.art}${c.par ? ' §' + c.par : ''}${c.inc ? ' ' + c.inc : ''}: ${c.text.slice(0, 70)}`;
    const run = () => {
      expect(items(c.text)).toEqual(c.items);
      if (c.targets && (have.has(c.law) || c.targets.some((t) => !t.startsWith('!')))) {
        const ctx = { law: c.law, art: c.art, ns: c.art.startsWith('ADCT') ? 'ADCT' : '', par: c.par ?? null, inc: c.inc ?? null };
        const got = scanRefs(c.text).flatMap((s) => s.items).map((it) => {
          const t = resolve(it, ctx, repo);
          return t.ok ? t.unitId : '!' + t.reason;
        });
        expect(got).toEqual(c.targets);
      }
    };
    // Limitações conhecidas ficam registradas com a resposta correta; o teste avisa quando passarem a funcionar.
    if (c.known) it.fails(`${name} [limitação: ${c.known}]`, run);
    else it(name, run);
  }
});

describe('reconhecimento — formas específicas', () => {
  it.each([
    ['art. 18', ['a18']],
    ['art. 1º', ['a1']],
    ['art. 1°', ['a1']],
    ['art. 1o', ['a1']],
    ['artigo 5º', ['a5']],
    ['Art. 5º', ['a5']],
    ['art. 1.015', ['a1015']],
    ['art. 54-A', ['a54-A']],
    ['arts. 1º a 3º', ['a1', 'a2', 'a3']],
    ['incisos I a III', ['iI', 'iII', 'iIII']],
    ['alíneas "a" a "c"', ['ala', 'alb', 'alc']],
    ['§§ 1º e 2º', ['p1', 'p2']],
    ['parágrafo único', ['ppu']],
    ['caput', ['pcaput']],
    ['artigo anterior', ['aprev']],
    ['artigo antecedente', ['aprev']],
    ['artigo seguinte', ['anext']],
    ['parágrafo anterior', ['pprev']],
    ['neste artigo', ['acur']],
    ['inciso I do § 1º do art. 18', ['a18 p1 iI']],
    ['art. 18, § 1º, I', ['a18 p1 iI']],
    ['art. 18, § 1º, inciso I, alínea b', ['a18 p1 iI alb']],
  ])('%s', (t, exp) => expect(items(t)).toEqual(exp));

  it.each([
    ['art. 5º desta Lei', 'self a5'],
    ['art. 5º deste Código', 'self a5'],
    ['art. 5º da presente Lei', 'self a5'],
    ['art. 5º da Constituição Federal', 'cf88 a5'],
    ['art. 5º da Constituição da República', 'cf88 a5'],
    ['art. 5º da CF', 'cf88 a5'],
    ['art. 5º do ADCT', 'cf88/ADCT a5'],
    ['art. 5º do Ato das Disposições Constitucionais Transitórias', 'cf88/ADCT a5'],
    ['art. 5º do CDC', 'cdc a5'],
    ['art. 5º do Código de Defesa do Consumidor', 'cdc a5'],
    ['art. 5º do CPC', 'cpc a5'],
    ['art. 5º do Código de Processo Civil', 'cpc a5'],
    ['art. 5º do Código Civil', 'cc a5'],
    ['art. 5º do Código Penal', 'cp a5'],
    ['art. 5º do Código de Processo Penal', 'cpp a5'],
    ['art. 5º da CLT', 'clt a5'],
    ['art. 5º do CTN', 'ctn a5'],
    ['art. 5º do Estatuto da Criança e do Adolescente', 'eca a5'],
    ['art. 5º da Lei de Introdução às Normas do Direito Brasileiro', 'lindb a5'],
    ['art. 5º da Lei nº 8.078, de 11 de setembro de 1990', 'lei8078 a5'],
    ['art. 5º da Lei nº 8.078/90', 'lei8078 a5'],
    ['art. 5º da Lei 8078', 'lei8078 a5'],
    ['art. 5º da Lei Complementar nº 101, de 4 de maio de 2000', 'lc101 a5'],
    ['art. 5º do Decreto-Lei nº 2.848, de 7 de dezembro de 1940', 'dl2848 a5'],
    ['art. 5º da Constituição de 1967', '? a5'],
  ])('lei citada: %s', (t, exp) => expect(items(t)).toEqual([exp]));

  it.each([
    'no prazo de 30 dias',
    'prevista na Seção II deste Capítulo',
    'nos termos da lei',
    'Emenda Constitucional nº 45, de 2004',
    'Lei nº 8.078, de 11 de setembro de 1990',
    'Os artigos de consumo duráveis',
    'em dois turnos, por três quintos dos votos',
  ])('sem remissão: %s', (t) => expect(scanRefs(t)).toEqual([]));

  it.each([
    // CTN, art. 156, VII
    ['o disposto no artigo 150 e seus §§ 1º e 4º;', ['a150', 'a150 p1', 'a150 p4']],
    // CPM, art. 366
    ['previstos nos arts. 143 e seu § 1°, 144 e seus §§ 1º e 2º', ['a143', 'a143 p1', 'a144', 'a144 p1', 'a144 p2']],
    // CPP, art. 13-A
    ['Nos crimes previstos nos arts. 148, 149 e 149-A, no § 3º do art. 158 e no art. 159 do Decreto-Lei no 2.848, de 7 de dezembro de 1940 (Código Penal)',
      ['dl2848 a148', 'dl2848 a149', 'dl2848 a149-A', 'dl2848 a158 p3', 'dl2848 a159']],
  ])('possessivo e "no" que abre item: %s', (t, exp) => expect(items(t)).toEqual(exp));

  it('não confunde número de dias com artigo', () => {
    expect(items('observado o prazo do art. 10, 15 dias depois')).toEqual(['a10']);
  });

  it('marca a posição exata do trecho', () => {
    const t = 'sem prejuízo do disposto nos incisos II e III do § 1° deste artigo.';
    const [sp] = scanRefs(t);
    expect(t.slice(sp.start, sp.end)).toBe('incisos II e III do § 1° deste artigo');
  });

  it('acrescentar uma lei ao catálogo passa a reconhecer seus nomes', () => {
    const r = createRecognizer([...CATALOG, { id: 'lsa', short: 'LSA', title: 'Lei das S.A.', kind: 'lei', number: '6404', url: '', aliases: ['Lei das Sociedades por Ações', 'LSA'] }]);
    expect(r.scan('art. 158 da Lei das Sociedades por Ações').flatMap((s) => s.items.map(fmtItem))).toEqual(['lsa a158']);
    expect(r.scan('art. 158 da LSA').flatMap((s) => s.items.map(fmtItem))).toEqual(['lsa a158']);
  });
});
