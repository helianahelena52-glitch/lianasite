import { describe, expect, it } from 'vitest';
import { cleanStfText, parseStfList } from '../src/juris/stf';
import { parseStjVerbetes } from '../src/juris/stj';

const pdf = `\uf06e, SÚMULA 603 (SÚMULA CANCELADA) VEJA MAIS
É vedado ao banco mutuante reter salários para adimplir o mútuo.
(SÚMULA 603, SEGUNDA SEÇÃO, julgado em 22/02/2018, DJe 26/02/2018) SÚMULA CANCELADA: A
Segunda Seção determinou o cancelamento.
Enunciados das
Súmulas do STJ
scon.stj.jus.br/SCON/sumstj/ 1
\f , SÚMULA 230 VEJA MAIS
Compete ao órgão gestor de mão-de-
obra, nos termos do art. 5º (inciso II) da lei. (PRIMEIRA
SEÇÃO, julgado em 9/6/2024, DJe de 17/6/2024)
`;

describe('súmulas do STJ (PDF oficial)', () => {
  const [a, b] = parseStjVerbetes(pdf);
  it('separa enunciado, situação e data', () => {
    expect(a).toMatchObject({ id: 'stj-sumula-603', status: 'cancelada', date: '2018-02-22', text: 'É vedado ao banco mutuante reter salários para adimplir o mútuo.' });
  });
  it('junta linhas e ignora cabeçalho e rodapé de página', () => {
    expect(b).toMatchObject({ number: 230, status: 'vigente', date: '2024-06-09', text: 'Compete ao órgão gestor de mão-de-obra, nos termos do art. 5º (inciso II) da lei.' });
  });
  it('súmula alterada vale com a redação nova', () => {
    const [p] = parseStjVerbetes('SÚMULA 309 (SÚMULA ALTERADA) VEJA MAIS\nRedação nova. (SÚMULA 309, SEGUNDA SEÇÃO, julgado em 22/03/2006) SÚMULA\nALTERADA: REDAÇÃO ANTERIOR: Antiga.');
    expect(p).toMatchObject({ status: 'vigente', text: 'Redação nova.' });
  });
  it('falha quando o formato não é reconhecido', () => {
    expect(() => parseStjVerbetes('SÚMULA 1 VEJA MAIS\nTexto sem referência.')).toThrow(/referência/);
  });
});

describe('súmulas do STF (páginas do portal)', () => {
  it('reconhece links com &nbsp; no número', () => {
    const l = parseStfList('<a href="sumariosumulas.asp?base=26&sumula=1185">\n\tSúmula Vinculante&nbsp;1\n&nbsp;\n</a>');
    expect(l.map((x) => x.number)).toEqual([1]);
  });
  it('fica só com o enunciado e lê a situação', () => {
    expect(cleanStfText('É vedada a expulsão. Jurisprudência selecionada &#9679; Condições')).toEqual({ text: 'É vedada a expulsão.' });
    expect(cleanStfText('A taxa é inconstitucional. ( revogada) Aplicação em julgados do STF')).toEqual({ text: 'A taxa é inconstitucional.', status: 'revogada' });
    expect(cleanStfText('Regula-se pela lei vigente. (alterada)')).toEqual({ text: 'Regula-se pela lei vigente.' });
    expect(cleanStfText('Prevalece a competência. [Tese definida na AP 937 QO.]')).toEqual({ text: 'Prevalece a competência.' });
    expect(cleanStfText('Quanto à tarifa flexível. Aplicação em ')).toEqual({ text: 'Quanto à tarifa flexível.' });
    expect(cleanStfText('A Súmula Vinculante 30 está pendente de publicação. Mapa do Site')).toEqual({ text: '' });
  });
});
