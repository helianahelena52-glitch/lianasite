import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CATALOG } from '../src/core/catalog';
import { diffUnits, wordDiff } from '../src/core/history';
import { lawHeader, parseHeader } from '../src/core/meta';
import { indexLaw, parseLaw } from '../src/core/parser';
import { computeLawRefs, declaredLaw } from '../src/core/precompute';
import { makeRepo } from '../src/core/resolve';
import { flattenLaw } from '../src/core/units';
import { buildDatabase, type BuildStats } from '../src/db/build';
import { parseQuery, search } from '../src/db/search';
import { autoLink, mergeRefs, parsePasted, precedentLabel } from '../src/juris/precedents';
import { parseStfList } from '../src/juris/stf';
import { collectedRepo, fixture, loadCollected } from './load';

const META = { id: 'teste', short: 'Lei Teste', title: 'Lei de teste', kind: 'lei' as const, number: '1', url: '' };
const law = (t: string) => indexLaw(parseLaw(t, META));
const real = Object.fromEntries(loadCollected().map((l) => [l.id, l]));

describe('dispositivos (units)', () => {
  it('achata a lei com ids, rótulos, pai e ordem', () => {
    const u = flattenLaw(law('Art. 1º Caput:\nI - um;\na) letra;\n§ 1º Parágrafo:\nI - inciso do parágrafo.\nArt. 2º Outro.'));
    expect(u.map((x) => x.id)).toEqual(['teste:art1', 'teste:art1:iI', 'teste:art1:iI:aa', 'teste:art1:p1', 'teste:art1:p1:iI', 'teste:art2']);
    expect(u.map((x) => x.ord)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(u[4].parentId).toBe('teste:art1:p1');
    expect(u[4].cite).toBe('Lei Teste, art. 1º, § 1º, I');
    expect(u[2].label).toBe('a)');
  });

  it.skipIf(!real.cdc)('CDC real: ids únicos e caminho no sumário', () => {
    const u = flattenLaw(real.cdc);
    expect(new Set(u.map((x) => x.id)).size).toBe(u.length);
    expect(u.find((x) => x.id === 'cdc:art18:p1:iII')?.text).toMatch(/restituição imediata/);
  });

  it('ids únicos em todas as leis coletadas', () => {
    for (const l of Object.values(real)) {
      const u = flattenLaw(l);
      expect(new Set(u.map((x) => x.id)).size, l.id).toBe(u.length);
    }
  });
});

describe('metadados do cabeçalho', () => {
  it('número, data e URN LexML', () => {
    expect(parseHeader(['Presidência da República', 'LEI Nº 8.078, DE 11 DE SETEMBRO DE 1990.'])).toEqual({ kind: 'lei', number: '8078', date: '1990-09-11' });
    expect(parseHeader(['DECRETO-LEI Nº 2.848, DE 7 DE DEZEMBRO DE 1940.'])).toMatchObject({ kind: 'dl', number: '2848', date: '1940-12-07' });
    expect(parseHeader(['LEI COMPLEMENTAR Nº 101, DE 4 DE MAIO DE 2000'])).toMatchObject({ kind: 'lc', number: '101', date: '2000-05-04' });
  });
  it.skipIf(!real.cdc)('CDC real', () => {
    expect(lawHeader(real.cdc)).toMatchObject({ urn: 'urn:lex:br:federal:lei:1990-09-11;8078', date: '1990-09-11' });
  });
});

describe('histórico de alterações', () => {
  const v1 = flattenLaw(law('Art. 1º O prazo é de trinta dias.\nArt. 2º Vigente.\nArt. 3º Será revogado.'));
  const v2 = flattenLaw(law('Art. 1º O prazo é de sessenta dias. (Redação dada pela Lei nº 9, de 2025)\nArt. 2º Vigente.\nArt. 2º-A Novo.'));

  it('detecta dispositivos alterados, incluídos e removidos pelo id estável', () => {
    const c = diffUnits(v1, v2);
    expect(c.map((x) => [x.unitId, x.type])).toEqual([['teste:art1', 'changed'], ['teste:art2-A', 'added'], ['teste:art3', 'removed']]);
    expect(c[0].notesAfter).toEqual(['(Redação dada pela Lei nº 9, de 2025)']);
  });

  it('diff por palavras', () => {
    expect(wordDiff('O prazo é de trinta dias.', 'O prazo é de sessenta dias.')).toEqual([
      { t: '=', s: 'O prazo é de ' }, { t: '-', s: 'trinta' }, { t: '+', s: 'sessenta' }, { t: '=', s: ' dias.' },
    ]);
  });
});

describe('remissões pré-calculadas', () => {
  it('lei declarada no caput vale para os incisos (Lei 8.072, art. 1º)', () => {
    const caput = 'São considerados hediondos os seguintes crimes, todos tipificados no Decreto-Lei nº 2.848, de 7 de dezembro de 1940 - Código Penal, consumados ou tentados:';
    expect(declaredLaw(caput, 'lhed')).toMatchObject({ kind: 'dl', num: '2848' });
    expect(declaredLaw('Aplica-se o Código Penal.', 'lhed')).toBeUndefined();
  });

  it.skipIf(!real.lhed || !real.cp)('Lei 8.072 real: "homicídio (art. 121)" aponta para o Código Penal', () => {
    const rows = computeLawRefs(real.lhed, collectedRepo());
    expect(rows.find((r) => r.src === 'lhed:art1:iI')?.dst).toBe('cp:art121');
  });

  it.skipIf(!real.cdc)('CDC art. 18 § 4º', () => {
    const rows = computeLawRefs(real.cdc, collectedRepo()).filter((r) => r.src === 'cdc:art18:p4');
    expect(rows.map((r) => r.dst)).toEqual(['cdc:art18:p1:iI', 'cdc:art18:p1:iII', 'cdc:art18:p1:iIII']);
    expect(rows[0].snippet).toBe('inciso I do § 1° deste artigo');
  });
});

describe('parser — casos encontrados na coleta completa', () => {
  it('número de artigo sem ponto de milhar ou partido no HTML (CC "Art. 1337.", LGPD "Art. 5 7.")', () => {
    const l = law('Art. 1.336. São deveres.\nArt. 1337. O condômino que não cumpre.\nArt. 1.338. Resolvendo.\nArt. 1.33 9. Os direitos.');
    expect(l.arts.map((a) => a.key)).toEqual(['1336', '1337', '1338', '1339']);
    expect(l.artMap['1337'].text).toBe('O condômino que não cumpre.');
    expect(l.artMap['1339'].label).toBe('Art. 1.339');
  });

  it('"§ 6º B" depois do "§ 6º-A" é o § 6º-B (Código Eleitoral, art. 135)', () => {
    const l = law('Art. 135. Texto.\n§ 6º Seis.\n§ 6º-A Seis A.\n§ 6º B (VETADO)\n§ 7º Sete.');
    expect(l.artMap['135'].par.map((p) => p.n)).toEqual(['6', '6-A', '6-B', '7']);
  });

  it('parágrafos de artigo com caput tachado não caem no artigo anterior (CLT, art. 188)', () => {
    const l = law('Art. 187. Caldeiras.\nParágrafo único. Normas.\n§ 1º Prontuário.\n§ 2º Registro.\nParágrafo único. Medidas.\nArt. 189. Insalubres.');
    expect(l.artMap['187'].par.map((p) => p.n)).toEqual(['pu']);
    expect(l.artMap['188'].orphan).toBe(true);
    expect(l.artMap['188'].notes[0]).toMatch(/Caput tachado/);
    expect(l.artMap['188'].par.map((p) => p.n)).toEqual(['1', '2', 'pu']);
  });
});

describe('jurisprudência', () => {
  it('lê enunciados colados (súmula, vinculante, OJ, temas), situação e ligação manual', () => {
    const ps = parsePasted([
      'Súmula 297 do STJ: O Código de Defesa do Consumidor é aplicável às instituições financeiras. [cdc 3 §2]',
      'Súmula Vinculante 25: É ilícita a prisão civil de depositário infiel, qualquer que seja a modalidade do depósito.',
      'OJ 394 da SDI-1 do TST: Texto da orientação.',
      'Tema 1046 RG: Texto da tese.',
      'Tema Repetitivo 1061: Texto do repetitivo.',
      'Súmula 4/STF: Texto antigo. (cancelada)',
      'linha que não é enunciado',
    ].join('\n'));
    expect(ps.map((p) => p.id)).toEqual(['stj-sumula-297', 'stf-sv-25', 'tst-oj-sdi1-394', 'stf-tema-rg-1046', 'stj-repetitivo-1061', 'stf-sumula-4']);
    expect(ps[0].refs).toEqual([{ unit: 'cdc:art3:p2', how: 'manual' }]);
    expect(ps[5].status).toBe('cancelada');
    expect(ps[5].text).toBe('Texto antigo.');
    expect(ps.map(precedentLabel)).toEqual(['Súmula 297/STJ', 'Súmula Vinculante 25', 'OJ 394 da SDI-1/TST', 'Tema 1046 da Repercussão Geral (STF)', 'Tema Repetitivo 1061 (STJ)', 'Súmula 4/STF']);
  });

  it.skipIf(!real.cf88)('liga automaticamente pelos artigos citados no enunciado', () => {
    const [p] = parsePasted('Súmula 1 do STJ: Aplica-se o art. 5º, LV, da Constituição Federal e o art. 6º, VIII, do CDC; o art. 3º não basta.');
    expect(autoLink(p, collectedRepo()).map((r) => r.unit)).toEqual(['cf88:art5:iLV', 'cdc:art6:iVIII']);
  });

  it('junta ligações sem repetir, com prioridade para a curadoria', () => {
    expect(mergeRefs([{ unit: 'cdc:art3', how: 'auto' }], [{ unit: 'cdc:art3', how: 'manual' }, { unit: 'lixo', how: 'manual' }])).toEqual([{ unit: 'cdc:art3', how: 'manual' }]);
  });

  it('STF: lê a lista de súmulas com situação (página oficial salva)', () => {
    const list = parseStfList(fixture('juris/stf-sumulas-lista.html'));
    expect(list.length).toBeGreaterThan(700);
    expect(list.slice(0, 4).map((x) => [x.number, x.status])).toEqual([[1, 'vigente'], [2, 'vigente'], [3, 'superada'], [4, 'cancelada']]);
    expect(list[0].url).toBe('https://portal.stf.jus.br/jurisprudencia/sumariosumulas.asp?base=30&sumula=1451');
  });
});

describe('busca', () => {
  it('monta a consulta FTS5', () => {
    expect(parseQuery('inversão do ônus')).toEqual({ match: 'inversão* AND do AND ônus*' });
    expect(parseQuery('"repetição do indébito" lei:cdc')).toEqual({ match: '"repetição do indébito"', law: 'cdc' });
    expect(parseQuery('algemas -militar tipo:sumula')).toEqual({ match: 'algemas* NOT militar*', kind: 'precedent' });
    expect(parseQuery('-só')).toBeNull();
  });
});

describe('banco (db:build)', () => {
  let dir: string;
  let db: DatabaseSync;
  let stats: BuildStats;
  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), 'vmv-'));
    stats = buildDatabase(join(import.meta.dirname, '..', 'data'), join(dir, 'db.sqlite'));
    db = new DatabaseSync(join(dir, 'db.sqlite'));
  });
  afterAll(() => {
    db?.close();
    rmSync(dir, { recursive: true, force: true });
  });

  it('carrega todas as leis coletadas com dispositivos e remissões', () => {
    expect(stats.laws).toBe(loadCollected().length);
    expect(stats.units).toBeGreaterThan(30000);
    expect(stats.refsResolved / stats.refs).toBeGreaterThan(0.9);
    const row = db.prepare('SELECT url, urn, n_arts FROM laws WHERE id = ?').get('cdc') as { url: string; urn: string; n_arts: number };
    expect(row.url).toBe(CATALOG.find((c) => c.id === 'cdc')!.url);
    expect(row.urn).toBe('urn:lex:br:federal:lei:1990-09-11;8078');
  });

  it('remissões de um dispositivo e quem o cita', () => {
    const out = db.prepare('SELECT dst FROM refs WHERE src = ? ORDER BY start').all('cdc:art18:p4') as { dst: string }[];
    expect(out.map((r) => r.dst)).toEqual(['cdc:art18:p1:iI', 'cdc:art18:p1:iII', 'cdc:art18:p1:iIII']);
    const back = db.prepare('SELECT COUNT(*) AS n FROM refs WHERE dst = ?').get('cdc:art18:p1') as { n: number };
    expect(back.n).toBeGreaterThan(0);
  });

  it('jurisprudência ligada ao artigo', () => {
    const rows = db.prepare('SELECT p.label FROM precedent_refs r JOIN precedents p ON p.id = r.precedent_id WHERE r.unit_id = ?').all('cdc:art3:p2') as { label: string }[];
    expect(rows.map((r) => r.label)).toContain('Súmula 297/STJ');
  });

  it('busca com acentos ignorados', () => {
    const hits = search(db, 'repeticao do indebito lei:cdc');
    expect(hits[0]?.id).toBe('cdc:art42:pu');
    expect(search(db, 'instituicoes financeiras tipo:sumula').map((h) => h.id)).toContain('stj-sumula-297');
  });

  it('o esquema tem as tabelas pedidas', () => {
    const t = (db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all() as { name: string }[]).map((r) => r.name);
    for (const n of ['laws', 'units', 'refs', 'precedents', 'precedent_refs', 'user_progress', 'cards', 'reviews', 'questions', 'answers', 'notes', 'unit_history', 'headings'])
      expect(t).toContain(n);
  });
});

it('manifesto do acervo', () => {
  const m = JSON.parse(readFileSync(join(import.meta.dirname, '..', 'data/manifest.json'), 'utf8')) as { id: string; url: string; collectedAt: string }[];
  expect(m.length).toBe(loadCollected().length);
  expect(m.every((x) => x.url.startsWith('https://www.planalto.gov.br/') && x.collectedAt)).toBe(true);
});

// evita aviso de import não usado quando as leis não estão coletadas
void makeRepo;
