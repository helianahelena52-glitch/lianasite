import { describe, expect, it } from 'vitest';
import { DOMParser } from 'linkedom';
import { decodePage, htmlToText, preparePlanaltoHtml } from '../src/core/html';
import { countUnits, indexLaw, parseLaw } from '../src/core/parser';
import { articleIdOf, parseUnitId, unitId } from '../src/core/ids';
import { artDisplay, intToRoman, romanToInt, splitNotes } from '../src/core/text';
import type { LawMeta } from '../src/core/types';
import { loadCollected, seedLaws } from './load';

const META: LawMeta = { id: 'teste', short: 'Lei Teste', title: 'Lei de teste', kind: 'lei', number: '1', url: '' };
const parse = (t: string, meta = META, fillGaps = false) => indexLaw(parseLaw(t, meta, { fillGaps }));
const fromHtml = (html: string, meta = META) => {
  const doc = new DOMParser().parseFromString(preparePlanaltoHtml(html), 'text/html') as unknown as Parameters<typeof htmlToText>[0];
  return parse(htmlToText(doc), meta);
};

describe('parser — estrutura', () => {
  const [cf, cdc, cpc] = seedLaws();

  it('lê artigos, parágrafos, incisos e títulos', () => {
    expect(cdc.arts.map((a) => a.key).slice(0, 4)).toEqual(['1', '2', '3', '6']);
    const a18 = cdc.artMap['18'];
    expect(a18.par.map((p) => p.n)).toEqual(['1', '2', '3', '4', '5', '6']);
    expect(a18.par[0].inc.map((i) => i.n)).toEqual(['I', 'II', 'III']);
    expect(a18.par[0].inc[2].text).toBe('o abatimento proporcional do preço.');
    expect(cdc.artMap['2'].par[0].n).toBe('pu');
  });

  it('artigos com ponto de milhar', () => {
    expect(cpc.artMap['1015'].label).toBe('Art. 1.015');
    expect(cpc.artMap['1015'].inc).toHaveLength(13);
  });

  it('separa as notas de alteração do texto', () => {
    const inc = cdc.artMap['6'].inc.find((i) => i.n === 'III')!;
    expect(inc.text).not.toMatch(/Redação/);
    expect(inc.notes).toEqual(['(Redação dada pela Lei nº 12.741, de 2012)']);
    expect(cf.artMap['5'].par[2].notes[0]).toMatch(/^\(Incluído pela Emenda Constitucional nº 45/);
  });

  it('junta o nome do título à linha de número ("TÍTULO I — DOS PRINCÍPIOS…")', () => {
    const h = cf.items.find((x) => x.t === 'h')!;
    expect(h.text).toBe('TÍTULO I — DOS PRINCÍPIOS FUNDAMENTAIS');
  });

  it('guarda o caminho no sumário de cada artigo', () => {
    const a = cdc.artMap['18'];
    const path = a.path!.map((i) => (cdc.items[i] as { text: string }).text);
    expect(path).toEqual(['TÍTULO I — Dos Direitos do Consumidor', 'CAPÍTULO IV — Da Qualidade de Produtos e Serviços, da Prevenção e da Reparação dos Danos', 'SEÇÃO III — Da Responsabilidade por Vício do Produto e do Serviço']);
  });

  it('versão antiga repetida é substituída pela nova', () => {
    const law = parse('Art. 1º Texto antigo.\nArt. 1º Texto novo. (Redação dada pela Lei nº 2, de 2020)\nArt. 2º Outro.');
    expect(law.arts.map((a) => a.text)).toEqual(['Texto novo.', 'Outro.']);
    expect(law.dup).toBe(1);
  });

  it('"§ 1º - O Presidente" não é um parágrafo "1º-O"', () => {
    const law = parse('Art. 64. A discussão.\n§ 1º - O Presidente da República poderá solicitar urgência.\n§ 2º-A Incluído.');
    expect(law.artMap['64'].par.map((p) => p.n)).toEqual(['1', '2-A']);
    expect(law.artMap['64'].par[0].text).toBe('O Presidente da República poderá solicitar urgência.');
  });

  it('aceita inciso sem travessão quando é o próximo da sequência', () => {
    const law = parse('Art. 52. Compete:\nI - processar;\nII processar e julgar os Ministros;\nIII - aprovar.');
    expect(law.artMap['52'].inc.map((i) => i.n)).toEqual(['I', 'II', 'III']);
  });

  it('alíneas direto no caput, sem inciso (CLT)', () => {
    const law = parse('Art. 482. Constituem justa causa:\na) ato de improbidade;\nb) incontinência de conduta;\nParágrafo único. Constitui igualmente justa causa.');
    expect(law.artMap['482'].al?.map((x) => x.n)).toEqual(['a', 'b']);
    expect(law.artMap['482'].par[0].n).toBe('pu');
  });

  it('artigo com letra e itens de alínea', () => {
    const law = parse('Art. 54-A. Este Capítulo:\nI - trata de:\na) crédito:\n1. consignado;\n2. pessoal;');
    const a = law.artMap['54-A'];
    expect(a.label).toBe('Art. 54-A');
    expect(a.inc[0].al[0].items?.map((x) => x.n)).toEqual(['1', '2']);
  });

  it('texto citado de outra lei fica como citação, sem virar artigo desta lei', () => {
    const law = parse([
      'Art. 116. Dê-se a seguinte redação ao art. 5º da Lei nº 7.347:',
      '"Art. 5º A ação principal e a cautelar poderão ser propostas:',
      '§ 4º O requisito da pré-constituição poderá ser dispensado." (NR)',
      'Art. 117. Esta lei entra em vigor.',
    ].join('\n'));
    expect(law.arts.map((a) => a.key)).toEqual(['116', '117']);
    expect(law.artMap['116'].par).toHaveLength(0);
    expect(law.artMap['116'].quote).toHaveLength(2);
  });

  it('para na assinatura e guarda o preâmbulo e a ementa', () => {
    const law = parse('LEI Nº 1, DE 2020\nDispõe sobre testes.\nO PRESIDENTE DA REPÚBLICA faço saber:\nArt. 1º Teste.\nBrasília, 1º de janeiro de 2020.\nArt. 2º Isto é anexo.');
    expect(law.arts).toHaveLength(1);
    expect(law.ementa).toBe('Dispõe sobre testes.');
  });

  it('lei que é anexo do ato que a aprova (CLT)', () => {
    const law = parse(
      'DECRETO-LEI Nº 5.452\nArt. 1º Fica aprovada a Consolidação que a este decreto-lei acompanha.\nArt. 2º Vigência.\nRio de Janeiro, 1 de maio de 1943.\nCONSOLIDAÇÃO DAS LEIS DO TRABALHO\nArt. 1º - Esta Consolidação estatui as normas.\nArt. 2º - Considera-se empregador a empresa.\nRio de Janeiro, 1 de maio de 1943.',
      { ...META, annexBody: true },
    );
    expect(law.arts.map((a) => a.text)).toEqual(['Esta Consolidação estatui as normas.', 'Considera-se empregador a empresa.']);
    expect(law.preamble.some((l) => /Fica aprovada/.test(l))).toBe(true);
  });

  it('marca dispositivos revogados', () => {
    const law = parse('Art. 1º Vigente.\nArt. 2º (Revogado pela Lei nº 9, de 2019)\nArt. 3º Vigente.');
    expect(law.artMap['2'].revoked).toBe(true);
    expect(law.artMap['2'].text).toBe('(Revogado)');
    expect(law.artMap['2'].notes).toEqual(['(Revogado pela Lei nº 9, de 2019)']);
  });

  it('cria marcador para artigo totalmente tachado (lacuna na numeração)', () => {
    const law = parse('Art. 1º Um.\nArt. 4º Quatro.', META, true);
    expect(law.arts.map((a) => a.key)).toEqual(['1', '2', '3', '4']);
    expect(parse('Art. 1º Um.\nArt. 4º Quatro.').arts).toHaveLength(2);
    expect(law.artMap['2'].stub).toBe(true);
  });

  it('CF: ADCT em namespace próprio, depois da assinatura do corpo permanente', () => {
    const law = parse(
      'Ato das Disposições Constitucionais Transitórias\nTÍTULO I\nDOS PRINCÍPIOS\nArt. 1º A República.\nBrasília, 5 de outubro de 1988.\nATO DAS DISPOSIÇÕES CONSTITUCIONAIS TRANSITÓRIAS\nArt. 1º O Presidente.\nUlysses Guimarães\n, Presidente',
      { ...META, id: 'cf88' },
    );
    expect(law.arts.map((a) => a.key)).toEqual(['1', 'ADCT-1']);
    expect(law.artMap['ADCT-1'].label).toBe('ADCT, Art. 1º');
    expect(law.artMap['ADCT-1'].text).toBe('O Presidente.');
  });
});

describe('HTML do Planalto', () => {
  it('descarta texto tachado (strike, s, del, line-through)', () => {
    const law = fromHtml(`<html><body>
      <p>Art. 1º Texto vigente.</p>
      <p><strike>Art. 2º Texto revogado em strike.</strike></p>
      <p><s>Art. 2º Texto revogado em s.</s></p>
      <p><del>Art. 2º Texto revogado em del.</del></p>
      <p><span style="text-decoration: line-through">Art. 2º Texto em line-through.</span></p>
      <p>Art. 2º Nova redação. <a href="#">(Redação dada pela Lei nº 5, de 2021)</a></p>
    </body></html>`);
    expect(law.arts.map((a) => a.text)).toEqual(['Texto vigente.', 'Nova redação.']);
    expect(law.artMap['2'].notes).toEqual(['(Redação dada pela Lei nº 5, de 2021)']);
  });

  it('ignora </body></html> perdidos no meio da página (como na CF)', () => {
    const law = fromHtml('<html><body><p>Art. 1º Um.</p></body></html><p>Art. 2º Dois.</p>');
    expect(law.arts).toHaveLength(2);
  });

  it('descarta rótulos que sobraram de texto tachado', () => {
    const law = fromHtml('<p>Art. 154. A União poderá:</p><p>I - um;</p><p>II - dois.</p><p>I - <strike>velho</strike></p><p>a) <strike>velha</strike></p>');
    expect(law.artMap['154'].inc.map((i) => i.n)).toEqual(['I', 'II']);
  });

  it('decodifica windows-1252 e UTF-8', () => {
    const w1252 = new Uint8Array([0x41, 0x72, 0x74, 0x2e, 0x20, 0x31, 0xba, 0x20, 0x43, 0xf3, 0x64, 0x69, 0x67, 0x6f]);
    expect(decodePage(w1252)).toBe('Art. 1º Código');
    expect(decodePage(new TextEncoder().encode('Art. 1º Código'))).toBe('Art. 1º Código');
    const u16 = new Uint8Array([0xff, 0xfe, ...[...'Art. 1º'].flatMap((c) => [c.charCodeAt(0), 0])]);
    expect(decodePage(u16)).toBe('Art. 1º');
  });
});

describe('ids estáveis', () => {
  it.each([
    [{ law: 'cdc', art: '18', par: '1', inc: 'I' }, 'cdc:art18:p1:iI'],
    [{ law: 'cdc', art: '6', inc: 'III' }, 'cdc:art6:iIII'],
    [{ law: 'cdc', art: '2', par: 'pu' }, 'cdc:art2:pu'],
    [{ law: 'cf88', art: 'ADCT-10' }, 'cf88:adct:art10'],
    [{ law: 'cf88', art: '7', inc: 'XXIX', al: 'a' }, 'cf88:art7:iXXIX:aa'],
    [{ law: 'cpc', art: '1.015' }, 'cpc:art1015'],
    [{ law: 'cc', art: '54-A', par: '2-B' }, 'cc:art54-A:p2-B'],
  ])('%j → %s', (p, id) => {
    expect(unitId(p)).toBe(id);
    const back = parseUnitId(id)!;
    expect(unitId(back)).toBe(id);
  });

  it('id do artigo a partir de qualquer dispositivo', () => {
    expect(articleIdOf('cdc:art18:p1:iI')).toBe('cdc:art18');
    expect(articleIdOf('cf88:adct:art10:p1')).toBe('cf88:adct:art10');
  });
});

describe('utilidades de texto', () => {
  it('romanos', () => {
    expect(romanToInt('LXXVIII')).toBe(78);
    expect(intToRoman(78)).toBe('LXXVIII');
    for (let n = 1; n < 200; n++) expect(romanToInt(intToRoman(n))).toBe(n);
  });
  it('exibição de artigos', () => {
    expect(artDisplay('1015')).toBe('1.015');
    expect(artDisplay('5')).toBe('5º');
    expect(artDisplay('54-A')).toBe('54-A');
    expect(artDisplay('10')).toBe('10');
  });
  it('notas com parênteses internos', () => {
    expect(splitNotes('Texto. (Redação dada pela Lei nº 1 (em vigor), de 2020)').notes).toEqual(['(Redação dada pela Lei nº 1 (em vigor), de 2020)']);
    expect(splitNotes('Texto (VETADO).').text).toBe('Texto (VETADO).');
  });
});

describe('leis reais coletadas (data/laws)', () => {
  const laws = Object.fromEntries(loadCollected().map((l) => [l.id, l]));
  const main = (id: string) => laws[id].arts.filter((a) => !a.ns);

  it.skipIf(!laws.cdc)('CDC: arts. 1º a 119, mais os artigos com letra', () => {
    const keys = new Set(main('cdc').map((a) => a.key));
    for (let i = 1; i <= 119; i++) expect(keys.has(String(i))).toBe(true);
    expect(keys.has('54-A')).toBe(true);
    expect(laws.cdc.artMap['18'].par[0].inc).toHaveLength(3);
    expect(laws.cdc.ementa).toMatch(/proteção do consumidor/);
  });

  it.skipIf(!laws.cf88)('CF: 250 artigos no corpo permanente e ADCT separado', () => {
    const keys = new Set(main('cf88').map((a) => a.key));
    for (let i = 1; i <= 250; i++) expect(keys.has(String(i)), `art. ${i}`).toBe(true);
    expect(laws.cf88.artMap['5'].inc.length).toBeGreaterThanOrEqual(79);
    expect(laws.cf88.artMap['ADCT-1']).toBeDefined();
    expect(laws.cf88.artMap['ADCT-1'].text).toMatch(/^O Presidente da República/);
    // Nada de texto tachado: a redação original do art. 52, I, foi substituída.
    expect(laws.cf88.artMap['52'].inc.map((i) => i.n).slice(0, 3)).toEqual(['I', 'II', 'III']);
  });

  it.skipIf(!laws.cpc)('CPC: arts. 1º a 1.072, sem buracos', () => {
    const keys = new Set(main('cpc').map((a) => a.key));
    for (let i = 1; i <= 1072; i++) expect(keys.has(String(i)), `art. ${i}`).toBe(true);
    expect(countUnits(laws.cpc)).toBeGreaterThan(3500);
  });
});
