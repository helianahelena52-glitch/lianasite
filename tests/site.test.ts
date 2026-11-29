import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { exportSite } from '../src/site/export';
import type { SiteArticle, SiteChunk, SiteLawIndex } from '../src/site/types';

describe('dados do site (public/data)', () => {
  let dir: string;
  const read = <T,>(rel: string) => JSON.parse(readFileSync(join(dir, rel), 'utf8')) as T;
  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), 'vmv-site-'));
    exportSite(join(import.meta.dirname, '..', 'data'), dir);
  });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it('índice da lei com sumário, artigos e blocos', () => {
    const ix = read<SiteLawIndex>('laws/cdc/index.json');
    expect(ix.url).toMatch(/^https:\/\/www\.planalto\.gov\.br\//);
    expect(ix.arts.find((a) => a[0] === '18')).toBeDefined();
    expect(ix.headings[0].text).toBe('TÍTULO I — Dos Direitos do Consumidor');
    expect(ix.paths.length).toBe(ix.arts.length);
  });

  it('bloco traz as remissões com o texto do alvo para a margem', () => {
    const ix = read<SiteLawIndex>('laws/cdc/index.json');
    const k = ix.arts.find((a) => a[0] === '18')![2];
    const c = read<SiteChunk>(`laws/cdc/${k}.json`);
    const a18 = c.items.find((x) => 'key' in x && x.key === '18') as SiteArticle;
    const p4 = a18.units.find((u) => u.id === 'cdc:art18:p4')!;
    expect(p4.text.slice(p4.refs![0].s, p4.refs![0].e)).toBe('inciso I do § 1° deste artigo');
    const t = c.targets[p4.refs![0].t[0]];
    expect(t).toMatchObject({ ok: true, label: 'CDC, art. 18, § 1º, I', law: 'cdc', art: '18', id: 'cdc:art18:p1:iI' });
    expect(t.lead).toMatch(/^§ 1º Não sendo o vício sanado/);
    expect(t.lines?.[0][1]).toMatch(/substituição do produto/);
  });

  it('remissão não resolvida vira alvo com explicação', () => {
    const ix = read<SiteLawIndex>('laws/cpc/index.json');
    const k = ix.arts.find((a) => a[0] === '1048')![2];
    const c = read<SiteChunk>(`laws/cpc/${k}.json`);
    expect(Object.values(c.targets).some((t) => !t.ok && /acervo/.test(t.why ?? ''))).toBe(true);
  });

  it('jurisprudência ligada ao artigo vai no bloco', () => {
    const ix = read<SiteLawIndex>('laws/cdc/index.json');
    const k = ix.arts.find((a) => a[0] === '3')![2];
    const c = read<SiteChunk>(`laws/cdc/${k}.json`);
    const a3 = c.items.find((x) => 'key' in x && x.key === '3') as SiteArticle;
    expect(a3.prec).toContain('stj-sumula-297');
    expect(c.prec['stj-sumula-297'].label).toBe('Súmula 297/STJ');
  });

  it('busca e catálogo', () => {
    const rows = read<[string, string, string][]>('search/cdc.json');
    expect(rows.find((r) => r[0] === 'cdc:art42:pu')?.[1]).toBe('CDC, art. 42, parágrafo único');
    expect(read<{ id: string }[]>('catalog.json').map((c) => c.id)[0]).toBe('cf88');
  });
});
