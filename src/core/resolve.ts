/**
 * Motor de remissões — resolução.
 * Liga cada item reconhecido ao dispositivo real (ou explica por que não deu).
 */
import { unitId } from './ids';
import { artDisplay, parDisplay, thousands } from './text';
import type { Artigo, IndexedLaw, Inciso, LawKind, LawMeta, MissingReason, Paragrafo, RefContext, RefItem, Target } from './types';

/** Onde o resolvedor busca as leis. */
export interface LawRepo {
  /** Lei carregada (com texto). */
  get(id: string): IndexedLaw | undefined;
  /** Metadados de qualquer lei conhecida (mesmo sem texto). */
  meta(id: string): LawMeta | undefined;
  /** Busca por espécie + número ("lei", "8078"). */
  byNumber(kind: LawKind, num: string): LawMeta | undefined;
}

export function makeRepo(laws: IndexedLaw[], catalog: LawMeta[] = []): LawRepo {
  const byId = new Map(laws.map((l) => [l.id, l]));
  const metas = new Map<string, LawMeta>();
  for (const c of catalog) metas.set(c.id, c);
  for (const l of laws) metas.set(l.id, l);
  return {
    get: (id) => byId.get(id),
    meta: (id) => metas.get(id),
    byNumber(kind, num) {
      const all = [...metas.values()].filter((m) => m.number === num);
      return all.find((m) => m.kind === kind) ?? (kind === 'lei' ? all.find((m) => m.kind === 'lei') : undefined) ?? (all.length === 1 && kind !== 'ec' && kind !== 'decreto' && kind !== 'mp' ? all[0] : undefined);
    },
  };
}

const KIND_LABEL: Record<LawKind, string> = { cf: 'CF', lei: 'Lei', lc: 'Lei Complementar', dl: 'Decreto-Lei', decreto: 'Decreto', mp: 'Medida Provisória', ec: 'Emenda Constitucional' };

const WHY: Record<MissingReason, string> = {
  'law-unknown': 'Não foi possível identificar a lei citada.',
  'law-not-in-collection': 'Esta lei ainda não está no acervo.',
  'art-not-found': 'Artigo não encontrado nesta lei.',
  'par-not-found': 'Parágrafo não encontrado no artigo.',
  'inc-not-found': 'Inciso não encontrado no artigo.',
  'al-not-found': 'Alínea não encontrada no inciso.',
  'no-article': 'Não foi possível saber de qual artigo se trata.',
};

function label(short: string, artKey: string | null, par?: string | null, inc?: string | null, al?: string | null): string {
  let s = short;
  if (artKey) {
    const adct = /^ADCT-/.test(artKey);
    s += (adct ? ', ADCT' : '') + ', art. ' + artDisplay(adct ? artKey.slice(5) : artKey);
  }
  if (par && par !== 'caput' && par !== 'prev') s += ', ' + parDisplay(par);
  if (inc) s += ', ' + inc;
  if (al) s += ', ' + al + ')';
  return s;
}

const miss = (reason: MissingReason, lbl: string, lawId?: string): Target => ({ ok: false, lawId, label: lbl, reason, why: WHY[reason] });

export function resolve(it: RefItem, ctx: RefContext, repo: LawRepo): Target {
  if (ctx.defaultLaw && !it.law && it.art && /^\d/.test(it.art)) {
    // Lei declarada no caput vale para os incisos; se não resolver lá, tenta na própria lei.
    const d = resolveOnce({ ...it, law: ctx.defaultLaw }, { ...ctx, defaultLaw: undefined }, repo);
    if (d.ok || d.reason === 'law-not-in-collection') return d;
  }
  const t = resolveOnce(it, ctx, repo);
  // Dentro do ADCT, "art. 233" sem lei indicada pode ser do corpo permanente da Constituição.
  if (!t.ok && ctx.ns === 'ADCT' && (!it.law || it.law.self) && it.art && /^\d/.test(it.art)) {
    const alt = resolveOnce({ ...it, law: { id: ctx.law } }, { ...ctx, ns: '' }, repo);
    if (alt.ok) return alt;
  }
  return t;
}

function resolveOnce(it: RefItem, ctx: RefContext, repo: LawRepo): Target {
  if (it.law?.unknown) return miss('law-unknown', it.law.raw ? it.law.raw.replace(/^(?:d[aeo]s?|n[aeo]s?|pel[ao])\s+/, '') : '?');
  let lawId: string | undefined = ctx.law;
  let ns = ctx.ns || '';
  if (it.law && !it.law.self) {
    if (it.law.num) {
      const m = repo.byNumber(it.law.kind ?? 'lei', it.law.num);
      if (!m) {
        const lbl = KIND_LABEL[it.law.kind ?? 'lei'] + ' nº ' + thousands(it.law.num) + (it.art && !/^(cur|prev|next)$/.test(it.art) ? ', art. ' + artDisplay(it.art) : '') + (it.par && !/^(caput|prev)$/.test(it.par) ? ', ' + parDisplay(it.par) : '') + (it.inc ? ', ' + it.inc : '') + (it.al ? ', ' + it.al + ')' : '');
        return miss('law-not-in-collection', lbl);
      }
      lawId = m.id;
      ns = '';
    } else {
      lawId = it.law.id;
      ns = it.law.ns || '';
    }
  }
  if (!lawId) return miss('law-unknown', '?');
  const meta = repo.meta(lawId);
  const law = repo.get(lawId);
  const short = meta?.short ?? lawId;
  const sameLaw = lawId === ctx.law;

  let artKey: string | null = null;
  if (it.art == null || it.art === 'cur') artKey = sameLaw ? ctx.art ?? null : null;
  else if (it.art === 'prev' || it.art === 'next') {
    if (law && sameLaw && ctx.art) {
      const i = law.arts.findIndex((a) => a.key === ctx.art);
      const j = it.art === 'prev' ? i - 1 : i + 1;
      artKey = i >= 0 && law.arts[j] ? law.arts[j].key : null;
    }
  } else artKey = (ns ? ns + '-' : '') + it.art;

  const rough = label(short, artKey, it.par, it.inc, it.al);
  if (!law) return miss(meta ? 'law-not-in-collection' : 'law-unknown', rough, lawId);
  if (!artKey) return miss('no-article', rough, lawId);
  const a = law.artMap[artKey];
  if (!a) return miss('art-not-found', rough, lawId);

  let p: Paragrafo | null = null;
  if (it.par === 'prev') {
    if (a.key === ctx.art && ctx.par) {
      const i = a.par.findIndex((x) => x.n === ctx.par);
      p = i > 0 ? a.par[i - 1] : i === 0 ? null : null;
      if (i < 0) return miss('par-not-found', rough, lawId);
    } else return miss('par-not-found', rough, lawId);
  } else if (it.par && it.par !== 'caput') {
    p = a.par.find((x) => x.n === it.par) ?? null;
    // Parágrafo único renumerado para § 1º por emenda posterior (o texto citante não foi atualizado).
    if (!p && it.par === 'pu' && a.par[0]?.n === '1') p = a.par[0];
    if (!p) return miss('par-not-found', rough, lawId);
  }

  let i: Inciso | null = null;
  if (it.inc) {
    // Inciso sem parágrafo indicado: caput → parágrafo onde o texto está → demais parágrafos.
    const pools: (Artigo | Paragrafo)[] = p
      ? [p]
      : it.par === 'caput'
        ? [a]
        : [a, ...(a.key === ctx.art && ctx.par ? a.par.filter((x) => x.n === ctx.par) : []), ...a.par];
    for (const c of pools) {
      const f = c.inc.find((x) => x.n === it.inc);
      if (f) {
        i = f;
        if (c !== a) p = c as Paragrafo;
        break;
      }
    }
    if (!i) return miss('inc-not-found', rough, lawId);
  }
  let alN: string | null = null;
  if (it.al) {
    if (!i) {
      // Alínea direto no caput/parágrafo (sem inciso, como na CLT).
      const direct: (Artigo | Paragrafo)[] = p ? [p] : [a, ...(a.key === ctx.art && ctx.par ? a.par.filter((x) => x.n === ctx.par) : []), ...a.par];
      for (const c of direct) {
        const x = c.al?.find((y) => y.n === it.al);
        if (x) {
          const pp = c === a ? undefined : (c as Paragrafo);
          return {
            ok: true, lawId, artKey: a.key, par: pp?.n, al: x.n,
            unitId: unitId({ law: lawId, art: a.key, par: pp?.n, al: x.n }),
            label: label(meta?.short ?? law.short, a.key, pp?.n, null, x.n),
          };
        }
      }
    }
    if (!i) {
      // Alínea sem inciso indicado: o inciso onde o texto está, depois os demais.
      const own = (c: Artigo | Paragrafo) => c.inc.filter((x) => x.n === ctx.inc);
      const here = a.key === ctx.art ? [...(p ? own(p) : []), ...(ctx.par ? a.par.filter((x) => x.n === ctx.par).flatMap(own) : own(a))] : [];
      const all = [...here, ...(p ? p.inc : [...a.inc, ...a.par.flatMap((x) => x.inc)])];
      i = all.find((x) => x.al.some((y) => y.n === it.al)) ?? null;
      if (i && !p) p = a.par.find((x) => x.inc.includes(i!)) ?? null;
    }
    const x = i?.al.find((y) => y.n === it.al);
    if (!x) return miss('al-not-found', rough, lawId);
    alN = x.n;
  }
  return {
    ok: true,
    lawId,
    artKey: a.key,
    par: p?.n,
    inc: i?.n,
    al: alN ?? undefined,
    unitId: unitId({ law: lawId, art: a.key, par: p?.n, inc: i?.n, al: alN }),
    label: label(meta?.short ?? law.short, a.key, p?.n, i?.n, alN),
  };
}
