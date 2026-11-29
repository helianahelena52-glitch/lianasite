/**
 * Metadados a partir da própria página do Planalto (número, data, ementa) e URN LexML.
 * O LexML exige um desafio anti-robô em JavaScript; por isso a fonte primária é o cabeçalho da lei.
 */
import { norm } from './text';
import type { LawKind, ParsedLaw } from './types';

const MESES = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

export interface LawHeader {
  kind?: LawKind;
  number?: string;
  /** Data de assinatura, AAAA-MM-DD. */
  date?: string;
  ementa?: string;
  urn?: string;
}

const KIND_URN: Record<LawKind, string> = { cf: 'constituicao', lei: 'lei', lc: 'lei.complementar', dl: 'decreto.lei', decreto: 'decreto', mp: 'medida.provisoria', ec: 'emenda.constitucional' };

export function lexmlUrn(kind: LawKind, date: string, number: string): string {
  return `urn:lex:br:federal:${KIND_URN[kind]}:${date};${number}`;
}

/** Lê "LEI Nº 8.078, DE 11 DE SETEMBRO DE 1990." / "DECRETO-LEI Nº 2.848, DE 7 DE DEZEMBRO DE 1940". */
export function parseHeader(lines: string[]): LawHeader {
  const h: LawHeader = {};
  for (const raw of lines.slice(0, 40)) {
    const l = norm(raw).replace(/\s+/g, ' ');
    const m = /^(lei complementar|decreto-lei|decreto lei|lei|medida provisoria|decreto|emenda constitucional)\s+n[º°o.]*\s*([\d.]+)\s*,?\s*de\s+(\d{1,2})[º°o]?\s+de\s+([a-z]+)\s+de\s+(\d{4})/.exec(l);
    if (m && !h.number) {
      const kind: LawKind = m[1] === 'lei complementar' ? 'lc' : m[1].startsWith('decreto') && m[1] !== 'decreto' ? 'dl' : m[1] === 'decreto' ? 'decreto' : m[1] === 'medida provisoria' ? 'mp' : m[1] === 'emenda constitucional' ? 'ec' : 'lei';
      const mes = MESES.indexOf(m[4]) + 1;
      h.kind = kind;
      h.number = m[2].replace(/\./g, '');
      if (mes) h.date = `${m[5]}-${String(mes).padStart(2, '0')}-${m[3].padStart(2, '0')}`;
    }
  }
  return h;
}

export function lawHeader(law: ParsedLaw): LawHeader {
  const h = parseHeader(law.preamble);
  if (law.kind === 'cf') {
    h.kind = 'cf';
    h.date = '1988-10-05';
    h.number = '1988';
  }
  h.ementa = law.ementa;
  if (h.kind && h.date && h.number) h.urn = lexmlUrn(h.kind, h.date, h.kind === 'cf' ? '1988' : h.number);
  return h;
}
