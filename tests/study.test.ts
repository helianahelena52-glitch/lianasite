import { describe, expect, it } from 'vitest';
import { flattenLaw } from '../src/core/units';
import { alternatives, clozeCandidates, mutations, numAlts, pickCloze, rng, swapsFor } from '../src/study/cloze';
import { humanInterval, intervalFor, preview, retrievability, review, W } from '../src/study/fsrs';
import {
  clozeCard, frontBackCard, generateQuestions, precedentCards, questionCE, questionDP, questionLink, questionMC, questionSum, studyable, wordPool,
  type StudyPrecedent, type StudyUnit,
} from '../src/study/generate';
import { loadCollected } from './load';

const laws = Object.fromEntries(loadCollected().map((l) => [l.id, l]));
const units = (id: string): StudyUnit[] =>
  flattenLaw(laws[id]).filter((u) => !u.revoked).map((u) => ({ id: u.id, law: id, art: u.artKey, cite: u.cite, text: u.text }));
const cdc = units('cdc');
const byId = new Map(cdc.map((u) => [u.id, u]));
const U = (id: string) => byId.get(id)!;

describe('FSRS', () => {
  const T = '2026-11-29';
  it('cartão novo: "Bom" agenda pela estabilidade inicial; "Errei" fica para hoje', () => {
    expect(review(undefined, 3, T)).toMatchObject({ due: '2026-12-03', reps: 1, lapses: 0, s: W[2] });
    expect(review(undefined, 1, T)).toMatchObject({ due: T, lapses: 1 });
    expect(review(undefined, 4, T).due > review(undefined, 3, T).due).toBe(true);
  });
  it('acertos seguidos aumentam o intervalo; um erro derruba a estabilidade', () => {
    let c = review(undefined, 3, T);
    const gaps: number[] = [];
    let day = T;
    for (let i = 0; i < 4; i++) {
      day = c.due;
      const n = review(c, 3, day);
      gaps.push((Date.parse(n.due) - Date.parse(day)) / 86_400_000);
      c = n;
    }
    for (let i = 1; i < gaps.length; i++) expect(gaps[i]).toBeGreaterThan(gaps[i - 1]);
    const lapse = review(c, 1, c.due);
    expect(lapse.s).toBeLessThan(c.s);
    expect(lapse.lapses).toBe(1);
    expect(lapse.due).toBe(c.due);
  });
  it('dificuldade sobe ao errar e desce ao acertar fácil (entre 1 e 10)', () => {
    const c = review(undefined, 3, T);
    expect(review(c, 1, '2026-12-03').d).toBeGreaterThan(c.d);
    expect(review(c, 4, '2026-12-03').d).toBeLessThan(c.d);
    let x = c;
    for (let i = 0; i < 30; i++) x = review(x, 1, '2026-12-03');
    expect(x.d).toBeLessThanOrEqual(10);
  });
  it('retenção de 90% no intervalo calculado', () => {
    expect(retrievability(intervalFor(10), 10)).toBeCloseTo(0.9, 1);
    expect(intervalFor(0.4)).toBe(1);
  });
  it('prévia legível dos botões', () => {
    expect(preview(undefined, T)).toEqual({ 1: 'hoje', 2: '1 d', 3: '4 d', 4: '14 d' });
    expect([0, 1, 45, 400].map(humanInterval)).toEqual(['hoje', '1 d', '2 meses', '1,1 anos']);
  });
});

describe('lacunas', () => {
  it('prefere prazos e números', () => {
    expect(pickCloze(U('cdc:art18:p1').text, 0)?.w).toBe('trinta dias');
    expect(clozeCandidates(U('cdc:art26:iII').text)[0]).toMatchObject({ w: 'noventa dias', k: 'num' });
  });
  it('sem número, usa palavra-chave ou sujeito', () => {
    const c = clozeCandidates(U('cdc:art18').text);
    expect(c.map((x) => x.w)).toContain('solidariamente');
  });
  it('valores alternativos de prazo e de quórum', () => {
    expect(numAlts('trinta dias')).toContain('noventa dias');
    expect(numAlts('trinta dias')).not.toContain('trinta dias');
    expect(numAlts('5 (cinco) anos')).toContain('3 (três) anos');
    expect(numAlts('5 (cinco) anos')).not.toContain('5 (cinco) anos');
    expect(numAlts('maioria absoluta')).toContain('dois terços');
    expect(swapsFor('Senado Federal')).toContain('Câmara dos Deputados');
    expect(swapsFor('solidariamente')).toEqual(['subsidiariamente']);
  });
  it('distratores sem repetir a resposta', () => {
    const cl = pickCloze(U('cdc:art18:p1').text, 0)!;
    const al = alternatives(cl, wordPool(cdc), rng(1));
    expect(al.length).toBe(3);
    expect(al).not.toContain('trinta dias');
    expect(new Set(al).size).toBe(3);
  });
});

describe('alterações estilo Cebraspe', () => {
  it('troca de prazo, palavra-chave e sujeito', () => {
    const kinds = (t: string) => mutations(t).map((m) => m.kind);
    expect(kinds(U('cdc:art18:p1').text)).toContain('prazo');
    expect(kinds(U('cdc:art18').text)).toContain('palavra');
    const cf52 = laws.cf88 ? flattenLaw(laws.cf88).find((u) => u.id === 'cf88:art52')!.text : 'Compete privativamente ao Senado Federal:';
    const m = mutations(cf52);
    expect(m.map((x) => x.kind)).toEqual(expect.arrayContaining(['palavra', 'sujeito']));
    expect(m.find((x) => x.kind === 'sujeito')!.text).toMatch(/Compete privativamente (ao|à) (Congresso Nacional|Câmara dos Deputados)/);
  });
  it('negação', () => {
    const t = 'A lei não excluirá da apreciação do Poder Judiciário lesão ou ameaça a direito.';
    const m = mutations(t).find((x) => x.kind === 'negacao')!;
    expect(m.text).toBe('A lei excluirá da apreciação do Poder Judiciário lesão ou ameaça a direito.');
    const p = mutations('O juiz poderá atribuir o ônus da prova.').find((x) => x.kind === 'negacao')!;
    expect(p.text).toBe('O juiz não poderá atribuir o ônus da prova.');
  });
  it('o texto alterado difere do original apenas no trecho trocado', () => {
    for (const mu of mutations(U('cdc:art18:p1').text)) {
      expect(mu.text).not.toBe(U('cdc:art18:p1').text);
      expect(mu.text.slice(0, mu.s)).toBe(U('cdc:art18:p1').text.slice(0, mu.s));
    }
  });
});

describe('cartões', () => {
  it('lacuna, frente/verso e súmula', () => {
    const c = clozeCard(U('cdc:art18:p1'))!;
    expect(c.id).toBe('cloze:cdc:art18:p1');
    expect(c.front).toContain('_____');
    expect(c.back.substr(c.blank![0], c.blank![1])).toBe('trinta dias');
    expect(frontBackCard(U('cdc:art42:pu'))!.front).toBe('O que diz o art. 42, parágrafo único?');
    expect(frontBackCard(U('cdc:art18:p1'))).toBeNull(); // termina em ":" — lista de incisos
    const ps = precedentCards({ id: 'stj-sumula-297', label: 'Súmula 297/STJ', court: 'STJ', text: 'O CDC é aplicável às instituições financeiras.', status: 'vigente', units: [] });
    expect(ps.map((x) => x.id)).toEqual(['sum:stj-sumula-297', 'sumr:stj-sumula-297']);
    expect(precedentCards({ id: 'x', label: 'x', court: 'STF', text: 'x', status: 'cancelada', units: [] })).toEqual([]);
  });
  it('não estuda dispositivo revogado ou vetado', () => {
    expect(studyable('(VETADO)')).toBe(false);
    expect(studyable('(Revogado)')).toBe(false);
  });
});

describe('questões', () => {
  const precs: StudyPrecedent[] = [
    { id: 'stj-sumula-297', label: 'Súmula 297/STJ', court: 'STJ', text: 'O Código de Defesa do Consumidor é aplicável às instituições financeiras.', status: 'vigente', units: ['cdc:art3:p2'] },
    { id: 'stj-sumula-479', label: 'Súmula 479/STJ', court: 'STJ', text: 'As instituições financeiras respondem objetivamente pelos danos gerados por fortuito interno.', status: 'vigente', units: ['cdc:art14'] },
    { id: 'stj-sumula-385', label: 'Súmula 385/STJ', court: 'STJ', text: 'Da anotação irregular em cadastro de proteção ao crédito, não cabe indenização por dano moral.', status: 'vigente', units: ['cdc:art43'] },
  ];

  it('certo/errado: gabarito coerente com a alteração', () => {
    for (let s = 1; s < 40; s++) {
      const q = questionCE(U('cdc:art18:p1'), rng(s))!;
      expect(q.options).toEqual(['Certo', 'Errado']);
      if (q.answer === 0) expect(q.stem).toBe(U('cdc:art18:p1').text);
      else {
        expect(q.stem).not.toBe(U('cdc:art18:p1').text);
        expect(q.explain.note).toMatch(/^Errado \(/);
      }
    }
  });
  it('lacuna de múltipla escolha', () => {
    const q = questionMC(U('cdc:art18:p1'), wordPool(cdc), rng(3))!;
    expect(q.options.length).toBeGreaterThanOrEqual(3);
    expect(q.options[q.answer]).toBe(q.explain.text.substr(q.explain.mark![0], q.explain.mark![1]));
    expect(new Set(q.options).size).toBe(q.options.length);
  });
  it('qual é o dispositivo', () => {
    const q = questionDP(U('cdc:art49'), cdc, rng(5))!;
    expect(q.options[q.answer]).toBe('CDC, art. 49');
    expect(q.options).toHaveLength(4);
  });
  it('qual súmula e ligação súmula ↔ dispositivo', () => {
    const q = questionSum(precs[0], precs, rng(2))!;
    expect(q.options[q.answer]).toBe('Súmula 297/STJ');
    const l = questionLink(precs[0], byId, cdc, rng(2))!;
    expect(l.options[l.answer]).toBe('CDC, art. 3º, § 2º');
  });
  it('lista variada, sem repetir, do tamanho pedido', () => {
    const qs = generateQuestions(cdc, precs, byId, { types: ['ce', 'mc', 'dp', 'sum', 'link'], n: 20, rnd: rng(42) });
    expect(qs).toHaveLength(20);
    expect(new Set(qs.map((q) => q.key)).size).toBe(20);
    expect(new Set(qs.map((q) => q.type)).size).toBeGreaterThanOrEqual(4);
    for (const q of qs) expect(q.answer).toBeGreaterThanOrEqual(0);
  });
  it('é reprodutível com a mesma semente', () => {
    const a = generateQuestions(cdc, precs, byId, { types: ['ce', 'mc'], n: 8, rnd: rng(7) });
    const b = generateQuestions(cdc, precs, byId, { types: ['ce', 'mc'], n: 8, rnd: rng(7) });
    expect(a).toEqual(b);
  });
});
