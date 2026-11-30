/**
 * Jurisprudência: súmulas, súmulas vinculantes, OJs e teses (repercussão geral / repetitivos).
 * Cada enunciado é ligado aos dispositivos que menciona (automático, pelo motor de remissões)
 * e aos que a curadoria indicar.
 */
import { recognizer } from '../core/refs';
import { resolve, type LawRepo } from '../core/resolve';
import { parseUnitId } from '../core/ids';
import { norm } from '../core/text';

export type Court = 'STF' | 'STJ' | 'TST';
export type PrecedentKind = 'sumula' | 'sv' | 'oj' | 'tema-rg' | 'repetitivo';
export type PrecedentStatus = 'vigente' | 'cancelada' | 'revogada' | 'superada' | 'revisada';

export interface Precedent {
  /** "stf-sv-11", "stj-sumula-297", "tst-oj-sdi1-394", "stf-tema-rg-1046", "stj-repetitivo-1061". */
  id: string;
  court: Court;
  kind: PrecedentKind;
  number: number;
  /** Para OJs do TST: "SDI-1", "SDI-2", "SDC"… */
  organ?: string;
  text: string;
  status: PrecedentStatus;
  /** Data de aprovação/publicação, AAAA-MM-DD (quando conhecida). */
  date?: string;
  source?: string;
  /** Dispositivos ligados (ids estáveis), com a origem da ligação. */
  refs: { unit: string; how: 'auto' | 'manual' | 'fonte' }[];
}

export const precedentId = (court: Court, kind: PrecedentKind, number: number, organ?: string) =>
  [court.toLowerCase(), kind, organ ? norm(organ).replace(/[^a-z0-9]/g, '') : '', number].filter(Boolean).join('-');

const KIND_LABEL: Record<PrecedentKind, string> = { sumula: 'Súmula', sv: 'Súmula Vinculante', oj: 'OJ', 'tema-rg': 'Tema', repetitivo: 'Tema Repetitivo' };

export function precedentLabel(p: Pick<Precedent, 'court' | 'kind' | 'number' | 'organ'>): string {
  if (p.kind === 'sv') return `Súmula Vinculante ${p.number}`;
  if (p.kind === 'oj') return `OJ ${p.number} da ${p.organ ?? 'SDI-1'}/TST`;
  if (p.kind === 'tema-rg') return `Tema ${p.number} da Repercussão Geral (STF)`;
  if (p.kind === 'repetitivo') return `Tema Repetitivo ${p.number} (STJ)`;
  return `${KIND_LABEL[p.kind]} ${p.number}/${p.court}`;
}

/**
 * Lê enunciados colados, um por linha, no formato do protótipo:
 *   Súmula 297 do STJ: O Código de Defesa do Consumidor é aplicável às instituições financeiras. [cdc 3 §2]
 *   Súmula Vinculante 11: Só é lícito o uso de algemas… [cf88 5 LXI]
 *   OJ 394 da SDI-1 do TST: …
 *   Tema 1046 RG: …        Tema Repetitivo 1061: …
 * O sufixo opcional [lei art (§par) (inciso)] liga o enunciado manualmente; "(cancelada)"/"(superada)" marcam a situação.
 */
export function parsePasted(input: string, defaultCourt: Court = 'STJ'): Precedent[] {
  const out: Precedent[] = [];
  for (const raw of input.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    let m: RegExpExecArray | null;
    let court: Court = defaultCourt, kind: PrecedentKind = 'sumula', number = 0, organ: string | undefined, rest = '';
    if ((m = /^S[úu]mula\s+Vinculante\s+(?:n[º°o.]*\s*)?(\d+)\s*(?:do\s+STF)?\s*[:.\-–—]\s*(.+)$/i.exec(line))) {
      court = 'STF'; kind = 'sv'; number = +m[1]; rest = m[2];
    } else if ((m = /^OJ\s+(?:n[º°o.]*\s*)?(\d+)\s+(?:da\s+)?(SB?DI-?\d|SDC|SDI-?\d)\s*(?:do\s+TST)?\s*[:.\-–—]\s*(.+)$/i.exec(line))) {
      court = 'TST'; kind = 'oj'; number = +m[1]; organ = m[2].toUpperCase().replace(/^SBDI/, 'SDI').replace(/SDI(\d)/, 'SDI-$1'); rest = m[3];
    } else if ((m = /^Tema\s+(?:Repetitivo\s+)?(\d+)\s*(RG|Repercuss[ãa]o\s+Geral|Repetitivo|STJ|STF)?\s*[:.\-–—]\s*(.+)$/i.exec(line))) {
      const rep = /Repetitivo/i.test(line.slice(0, 20)) || /STJ/i.test(m[2] ?? '');
      court = rep ? 'STJ' : 'STF'; kind = rep ? 'repetitivo' : 'tema-rg'; number = +m[1]; rest = m[3];
    } else if ((m = /^S[úu]mula\s+(?:n[º°o.]*\s*)?(\d+)\s*(?:(?:do|da|\/|-)\s*(STF|STJ|TST))?\s*[:.\-–—]\s*(.+)$/i.exec(line))) {
      court = (m[2]?.toUpperCase() as Court) || defaultCourt; number = +m[1]; rest = m[3];
    } else continue;

    let text = rest.trim();
    let status: PrecedentStatus = 'vigente';
    const st = /\((cancelad|superad|revisad)[ao]\)\s*$/i.exec(text) || /^\((cancelad|superad|revisad)[ao]\)\s*/i.exec(text);
    if (st) {
      status = (st[1].toLowerCase() + 'a') as PrecedentStatus;
      text = text.replace(st[0], '').trim();
    }
    const refs: Precedent['refs'] = [];
    const tag = /\[([a-z0-9]+)\s+([\dA-Z-]+)(?:\s+§\s*(\w+))?(?:\s+([IVXLC]+))?\]\s*$/.exec(text);
    if (tag) {
      text = text.slice(0, tag.index).trim();
      let id = `${tag[1]}:art${tag[2]}`;
      if (tag[3]) id += tag[3] === 'pu' ? ':pu' : ':p' + tag[3];
      if (tag[4]) id += ':i' + tag[4];
      refs.push({ unit: id, how: 'manual' });
    }
    out.push({ id: precedentId(court, kind, number, organ), court, kind, number, organ, text, status, refs });
  }
  return out;
}

/** Liga o enunciado aos dispositivos que ele cita ("art. 5º, LV, da CF"). Remissões sem lei indicada não são ligadas. */
export function autoLink(p: Precedent, repo: LawRepo): Precedent['refs'] {
  const found: Precedent['refs'] = [];
  for (const sp of recognizer().scan(p.text)) {
    for (const it of sp.items) {
      if (!it.law || it.law.self) continue;
      const t = resolve(it, { law: '' }, repo);
      if (t.ok) found.push({ unit: t.unitId, how: 'auto' });
    }
  }
  return found;
}

/** Junta ligações automáticas, da fonte e da curadoria, sem repetir. Ids inválidos são descartados. */
export function mergeRefs(...lists: Precedent['refs'][]): Precedent['refs'] {
  const seen = new Map<string, Precedent['refs'][number]>();
  const rank = { manual: 0, fonte: 1, auto: 2 } as const;
  for (const l of lists) for (const r of l) {
    if (!parseUnitId(r.unit)) continue;
    const prev = seen.get(r.unit);
    if (!prev || rank[r.how] < rank[prev.how]) seen.set(r.unit, r);
  }
  return [...seen.values()];
}
