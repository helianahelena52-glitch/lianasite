/**
 * Gera os dados estáticos do site a partir de data/: índice e blocos de cada lei (com remissões
 * pré-resolvidas e o texto dos alvos para a margem), jurisprudência, histórico e busca.
 */
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { CATALOG } from '../core/catalog';
import type { HistoryEntry } from '../core/history';
import { lawHeader } from '../core/meta';
import { computeLawRefs, type RefRow } from '../core/precompute';
import { makeRepo, type LawRepo } from '../core/resolve';
import type { Alinea, Artigo, IndexedLaw, Inciso } from '../core/types';
import { flattenLaw, type Unit } from '../core/units';
import { loadLaws, loadPrecedents } from '../db/build';
import { autoLink, mergeRefs, precedentLabel } from '../juris/precedents';
import type { SiteArticle, SiteCatalogEntry, SiteChunk, SiteHistoryChange, SiteLawIndex, SitePrecedent, SiteTarget, SiteUnit } from './types';

const WHY: Record<string, string> = {
  'law-unknown': 'Não foi possível identificar a lei citada.',
  'law-not-in-collection': 'Esta lei ainda não está no acervo.',
  'art-not-found': 'Artigo não encontrado nesta lei (pode ter sido revogado ou renumerado).',
  'par-not-found': 'Parágrafo não encontrado no artigo.',
  'inc-not-found': 'Inciso não encontrado no artigo.',
  'al-not-found': 'Alínea não encontrada.',
  'no-article': 'Não foi possível saber de qual artigo se trata.',
};

const CHUNK_UNITS = 140;
const cut = (s: string, n: number) => (s.length > n ? s.slice(0, n).replace(/\s\S*$/, '') + '…' : s);

/** Conteúdo de um dispositivo citado, para a margem e o pop-up. */
export function targetContent(law: IndexedLaw, unitId: string, byId: Map<string, Unit>): Pick<SiteTarget, 'lead' | 'lines'> {
  const u = byId.get(unitId);
  if (!u) return {};
  const a = law.artMap[u.artKey];
  const incLines = (list: Inciso[]): [string, string][] => list.flatMap((i) => [[i.n + ' –', i.text] as [string, string], ...i.al.map((x) => ['  ' + x.n + ')', x.text] as [string, string])]);
  const alLines = (list: Alinea[] | undefined): [string, string][] => (list ?? []).map((x) => [x.n + ')', x.text]);
  const MAX = 40;
  let lines: [string, string][] = [];
  let lead: string | undefined;
  if (u.kind === 'art') {
    lines = [[a.label, a.text], ...incLines(a.inc), ...alLines(a.al), ...a.par.flatMap((p) => [[p.label, p.text] as [string, string], ...incLines(p.inc), ...alLines(p.al)])];
  } else if (u.kind === 'par') {
    const p = a.par.find((x) => x.n === u.par)!;
    lines = [[p.label, p.text], ...incLines(p.inc), ...alLines(p.al)];
  } else if (u.kind === 'inc') {
    const parent = u.par ? a.par.find((x) => x.n === u.par)! : a;
    const i = parent.inc.find((x) => x.n === u.inc)!;
    lead = cut((u.par ? (parent as { label: string }).label + ' ' : '') + parent.text, 180);
    lines = [[i.n + ' –', i.text], ...alLines(i.al)];
  } else {
    const parentId = u.parentId && byId.get(u.parentId);
    lead = parentId ? cut(parentId.label + ' ' + parentId.text, 180) : undefined;
    lines = [[u.label, u.text]];
  }
  if (lines.length > MAX) lines = [...lines.slice(0, MAX), ['', `… (+${lines.length - MAX} linhas — abra o texto)`]];
  return { lead, lines };
}

function depthOf(u: Unit): number {
  if (u.kind === 'art') return 0;
  if (u.kind === 'par') return 1;
  if (u.kind === 'inc') return u.par ? 2 : 1;
  if (u.kind === 'al') return (u.par ? 1 : 0) + (u.inc ? 2 : 1);
  return 4;
}

export interface ExportStats { laws: number; chunks: number; bytes: number }

export function exportSite(dataDir: string, outDir: string): ExportStats {
  const laws = loadLaws(dataDir);
  const repo: LawRepo = makeRepo(laws, CATALOG);
  const lawById = new Map(laws.map((l) => [l.id, l]));
  const unitsByLaw = new Map(laws.map((l) => [l.id, flattenLaw(l)]));
  const unitIndex = new Map<string, Map<string, Unit>>();
  for (const [id, us] of unitsByLaw) unitIndex.set(id, new Map(us.map((u) => [u.id, u])));

  // Jurisprudência (ligada às unidades existentes).
  const known = (id: string) => [...unitIndex.values()].some((m) => m.has(id));
  const precs: SitePrecedent[] = loadPrecedents(dataDir).map((p) => ({
    id: p.id, label: precedentLabel(p), court: p.court, kind: p.kind, text: p.text, status: p.status,
    units: mergeRefs(p.refs, autoLink(p, repo)).map((r) => r.unit).filter(known),
  }));
  const precByUnit = new Map<string, string[]>();
  for (const p of precs) for (const u of p.units) precByUnit.set(u, [...(precByUnit.get(u) ?? []), p.id]);
  const precById = new Map(precs.map((p) => [p.id, p]));

  if (existsSync(outDir)) rmSync(outDir, { recursive: true });
  mkdirSync(join(outDir, 'laws'), { recursive: true });
  mkdirSync(join(outDir, 'search'), { recursive: true });
  mkdirSync(join(outDir, 'history'), { recursive: true });
  mkdirSync(join(outDir, 'study'), { recursive: true });
  let bytes = 0;
  const write = (rel: string, data: unknown) => {
    const s = JSON.stringify(data);
    bytes += s.length;
    writeFileSync(join(outDir, rel), s);
  };
  let nChunks = 0;
  const catalog: SiteCatalogEntry[] = [];

  for (const law of laws) {
    const units = unitsByLaw.get(law.id)!;
    const refs = computeLawRefs(law, repo, units);
    const refsBySrc = new Map<string, RefRow[]>();
    for (const r of refs) refsBySrc.set(r.src, [...(refsBySrc.get(r.src) ?? []), r]);
    const unitsByArt = new Map<string, Unit[]>();
    for (const u of units) unitsByArt.set(u.artKey, [...(unitsByArt.get(u.artKey) ?? []), u]);

    // Histórico agrupado por artigo.
    const histFile = join(dataDir, 'history', law.id + '.json');
    const hist: SiteHistoryChange[] = [];
    if (existsSync(histFile))
      for (const e of JSON.parse(readFileSync(histFile, 'utf8')) as HistoryEntry[])
        for (const c of e.changes) hist.push({ unit: c.unitId, label: unitIndex.get(law.id)!.get(c.unitId)?.cite ?? c.unitId, date: e.date, type: c.type, before: c.before, after: c.after });
    const histArts = new Set(hist.map((h) => h.unit.split(':').slice(0, h.unit.includes(':adct:') ? 3 : 2).join(':')));
    if (hist.length) write(`history/${law.id}.json`, hist);

    const headingPos = new Map<number, number>();
    const headings: SiteLawIndex['headings'] = [];
    const idxArts: SiteLawIndex['arts'] = [];
    const paths: number[][] = [];
    let chunk: SiteChunk = { law: law.id, index: 0, items: [], targets: {}, prec: {} };
    let chunkUnits = 0;
    mkdirSync(join(outDir, 'laws', law.id), { recursive: true });
    const flush = () => {
      write(`laws/${law.id}/${chunk.index}.json`, chunk);
      nChunks++;
      chunk = { law: law.id, index: chunk.index + 1, items: [], targets: {}, prec: {} };
      chunkUnits = 0;
    };

    law.items.forEach((x, i) => {
      if (x.t === 'h') {
        headingPos.set(i, headings.length);
        headings.push({ idx: i, lv: x.lv, text: x.text, arts: 0, first: idxArts.length });
        chunk.items.push({ h: headings.length - 1 });
        return;
      }
      const a = x as Artigo;
      const us = unitsByArt.get(a.key) ?? [];
      const path = (a.path ?? []).map((p) => headingPos.get(p)!).filter((p) => p != null);
      for (const p of path) headings[p].arts++;
      const art: SiteArticle = { key: a.key, id: us[0]?.id ?? '', label: a.label, units: [] };
      if (a.revoked) art.revoked = true;
      if (a.orphan) art.orphan = true;
      if (a.quote?.length) art.quote = a.quote;
      if (histArts.has(art.id)) art.hist = true;
      const prec = new Set<string>();
      for (const u of us) {
        const su: SiteUnit = { id: u.id, kind: u.kind, depth: depthOf(u), label: u.label, text: u.text };
        if (u.notes.length) su.notes = u.notes;
        const rs = refsBySrc.get(u.id);
        if (rs) {
          const spans = new Map<string, { s: number; e: number; t: string[] }>();
          for (const r of rs) {
            const key = r.dst ?? `x:${r.label}|${r.reason}`;
            const sp = spans.get(`${r.start}-${r.end}`) ?? { s: r.start, e: r.end, t: [] };
            if (!sp.t.includes(key)) sp.t.push(key);
            spans.set(`${r.start}-${r.end}`, sp);
            if (!chunk.targets[key]) {
              if (r.dst) {
                const tl = lawById.get(r.dstLaw!)!;
                const tu = unitIndex.get(tl.id)!.get(r.dst)!;
                chunk.targets[key] = { ok: true, label: r.label, law: tl.id, art: tu.artKey, id: r.dst, ...targetContent(tl, r.dst, unitIndex.get(tl.id)!) };
              } else chunk.targets[key] = { ok: false, label: r.label, why: WHY[r.reason!] ?? 'Não resolvida.' };
            }
          }
          su.refs = [...spans.values()];
        }
        art.units.push(su);
        for (const p of precByUnit.get(u.id) ?? []) prec.add(p);
        chunkUnits++;
      }
      if (prec.size) {
        art.prec = [...prec];
        for (const p of prec) chunk.prec[p] = precById.get(p)!;
      }
      idxArts.push([a.key, a.label, chunk.index, a.revoked ? 1 : 0]);
      paths.push(path);
      chunk.items.push(art);
      if (chunkUnits >= CHUNK_UNITS) flush();
    });
    if (chunk.items.length) flush();

    const h = lawHeader(law);
    const index: SiteLawIndex = {
      id: law.id, short: law.short, title: law.title, url: law.url, urn: law.urn ?? h.urn, date: h.date, ementa: h.ementa, group: law.group,
      collectedAt: law.collectedAt, updatedAt: law.updatedAt, preamble: law.preamble.slice(0, 30), headings, arts: idxArts, chunks: chunk.index, paths,
    };
    write(`laws/${law.id}/index.json`, index);
    write(`search/${law.id}.json`, units.filter((u) => u.text && !u.revoked).map((u) => [u.id, u.cite, u.text]));
    // Estudo: [id, artigo, citação, texto do "pai" (contexto), texto].
    const uIndex = unitIndex.get(law.id)!;
    write(`study/${law.id}.json`, units.filter((u) => u.text && !u.revoked && u.text.length > 25).map((u) => {
      const parent = u.parentId ? uIndex.get(u.parentId) : undefined;
      const lead = parent && u.kind !== 'par' ? cut((parent.kind === 'art' ? '' : parent.label + ' ') + parent.text, 220) : '';
      return [u.id, u.artKey, u.cite, lead, u.text];
    }));
    catalog.push({ id: law.id, short: law.short, title: law.title, group: law.group, url: law.url, arts: law.arts.filter((a) => !a.stub).length, updatedAt: law.updatedAt, collectedAt: law.collectedAt });
  }
  const order = new Map(CATALOG.map((c, i) => [c.id, i]));
  catalog.sort((a, b) => (order.get(a.id) ?? 999) - (order.get(b.id) ?? 999));
  write('catalog.json', catalog);
  write('juris.json', precs);
  return { laws: laws.length, chunks: nChunks, bytes };
}
