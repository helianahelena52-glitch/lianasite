import { describe, expect, it } from 'vitest';
import { CATALOG } from '../src/core/catalog';
import { scanRefs } from '../src/core/refs';
import { makeRepo, resolve } from '../src/core/resolve';
import type { RefContext, Target } from '../src/core/types';
import { collectedRepo, seedLaws } from './load';

/** Repositório com os trechos de demonstração (como no protótipo). */
const seed = makeRepo(seedLaws(), CATALOG);
const real = collectedRepo();

const res = (text: string, ctx: RefContext, repo = seed): Target[] =>
  scanRefs(text).flatMap((s) => s.items.map((it) => resolve(it, ctx, repo)));
const ids = (text: string, ctx: RefContext, repo = seed) => res(text, ctx, repo).map((t) => (t.ok ? t.unitId : '!' + t.reason));

describe('resolução', () => {
  it('liga "deste artigo" ao artigo em que o texto está', () => {
    expect(ids('alternativa do inciso I do § 1° deste artigo', { law: 'cdc', art: '18', par: '4' })).toEqual(['cdc:art18:p1:iI']);
  });

  it('gera rótulos legíveis', () => {
    const [t] = res('inciso I do § 1° deste artigo', { law: 'cdc', art: '18', par: '4' });
    expect(t.label).toBe('CDC, art. 18, § 1º, I');
    const [u] = res('art. 1.015, XI, do CPC', { law: 'cdc', art: '1' }, real);
    expect(u.label).toBe('CPC, art. 1.015, XI');
    const [v] = res('art. 48 do ADCT', { law: 'cdc', art: '1' }, real);
    expect(v.label).toBe('CF/88, ADCT, art. 48');
  });

  describe('inciso sem parágrafo indicado: caput → parágrafo atual → demais', () => {
    it('acha no caput primeiro', () => {
      // CDC art. 6º tem inciso III no caput.
      expect(ids('inciso III', { law: 'cdc', art: '6', par: 'pu' })).toEqual(['cdc:art6:iIII']);
    });
    it('depois no parágrafo onde o texto está', () => {
      // CDC art. 12: o caput não tem incisos; § 1º e § 3º têm I, II, III.
      expect(ids('inciso II', { law: 'cdc', art: '12', par: '3' })).toEqual(['cdc:art12:p3:iII']);
    });
    it('por fim nos demais parágrafos', () => {
      expect(ids('inciso II', { law: 'cdc', art: '12', par: '2' })).toEqual(['cdc:art12:p1:iII']);
    });
    it('"do caput" restringe ao caput', () => {
      expect(ids('inciso II do caput', { law: 'cdc', art: '12', par: '3' })).toEqual(['!inc-not-found']);
    });
  });

  it('artigo anterior e seguinte seguem a ordem real da lei (pula lacunas)', () => {
    // No trecho de demonstração, depois do art. 14 vem o 17.
    expect(ids('artigo anterior', { law: 'cdc', art: '17' })).toEqual(['cdc:art14']);
    expect(ids('artigo seguinte', { law: 'cdc', art: '14' })).toEqual(['cdc:art17']);
    expect(ids('artigo anterior', { law: 'cdc', art: '1' })).toEqual(['!no-article']);
  });

  it('parágrafo anterior', () => {
    expect(ids('prazo previsto no parágrafo anterior', { law: 'cdc', art: '18', par: '2' })).toEqual(['cdc:art18:p1']);
    expect(ids('inciso II do parágrafo anterior', { law: 'cf88', art: '220', par: '4' }, real)).toEqual(['cf88:art220:p3:iII']);
  });

  it('remissão a outra lei do acervo', () => {
    expect(ids('nos termos do art. 373, § 1º, do CPC', { law: 'cdc', art: '6' })).toEqual(['cpc:art373:p1']);
    expect(ids('art. 82 da Lei nº 8.078, de 11 de setembro de 1990', { law: 'cpc', art: '139' }, real)).toEqual(['cdc:art82']);
  });

  it('lei que não está no acervo vira link pontilhado com explicação', () => {
    const [t] = res('art. 13 da Lei nº 7.347, de 24 de julho de 1985', { law: 'cdc', art: '103' });
    expect(t.ok).toBe(false);
    if (!t.ok) {
      expect(t.reason).toBe('law-not-in-collection');
      expect(t.label).toBe('LACP, art. 13');
      expect(t.why).toMatch(/acervo/);
    }
    const [u] = res('art. 6º, inciso XIV, da Lei nº 7.713, de 22 de dezembro de 1988', { law: 'cpc', art: '1048' });
    expect(u.label).toBe('Lei nº 7.713, art. 6º, XIV');
  });

  it('artigo, parágrafo, inciso ou alínea inexistentes', () => {
    expect(ids('art. 999', { law: 'cdc', art: '1' }, real)).toEqual(['!art-not-found']);
    expect(ids('§ 9º do art. 18', { law: 'cdc', art: '1' }, real)).toEqual(['!par-not-found']);
    expect(ids('inciso IX do § 1º do art. 18', { law: 'cdc', art: '1' }, real)).toEqual(['!inc-not-found']);
    expect(ids('alínea z do inciso I do art. 5º', { law: 'cf88', art: '1' }, real)).toEqual(['!al-not-found']);
  });

  it('Constituição de 1967 não é a CF/88', () => {
    expect(ids('art. 123, § 2º, da Constituição de 1967', { law: 'cf88', art: 'ADCT-28', ns: 'ADCT' }, real)).toEqual(['!law-unknown']);
  });

  it('dentro do ADCT, artigo que só existe no corpo permanente', () => {
    expect(ids('na forma do art. 213', { law: 'cf88', art: 'ADCT-61', ns: 'ADCT' }, real)).toEqual(['cf88:art213']);
    expect(ids('art. 54 deste Ato', { law: 'cf88', art: 'ADCT-54-A', ns: 'ADCT' }, real)).toEqual(['cf88:adct:art54']);
  });

  it('parágrafo único renumerado para § 1º', () => {
    // CF art. 134: o antigo parágrafo único virou § 1º (EC 45/2004).
    expect(ids('art. 134, parágrafo único, da Constituição', { law: 'cf88', art: 'ADCT-22', ns: 'ADCT' }, real)).toEqual(['cf88:art134:p1']);
  });

  it('alínea sem inciso indicado: procura no inciso onde o texto está', () => {
    expect(ids('pessoas mencionadas na alínea a', { law: 'cf88', art: '105', inc: 'I' }, real)).toEqual(['cf88:art105:iI:aa']);
    expect(ids('na alínea a', { law: 'cf88', art: '105', inc: 'II' }, real)).toEqual(['cf88:art105:iII:aa']);
  });

  it('alínea direto no artigo, sem inciso (CLT)', () => {
    expect(ids('alíneas "a", "b" e "c" do artigo 311', { law: 'clt', art: '313', par: '1' }, real)).toEqual(['clt:art311:aa', 'clt:art311:ab', 'clt:art311:ac']);
    const [t] = res('art. 482, alínea "a"', { law: 'clt', art: '1' }, real);
    expect(t.label).toBe('CLT, art. 482, a)');
  });

  it('"do referido artigo" volta ao último artigo citado', () => {
    expect(ids('art. 213 da Constituição Federal, bem como as que preencham os requisitos dos incisos I e II do referido artigo', { law: 'cf88', art: 'ADCT-61', ns: 'ADCT' }, real))
      .toEqual(['cf88:art213', 'cf88:art213:iI', 'cf88:art213:iII']);
  });

  it('artigo totalmente tachado na fonte aparece como revogado, não como inexistente', () => {
    const law = real.get('cpc')!;
    expect(law.artMap['945'].revoked).toBe(true);
    expect(ids('art. 945', { law: 'cpc', art: '1' }, real)).toEqual(['cpc:art945']);
  });
});
