/**
 * Motor de remissões — reconhecimento.
 *
 * scan(texto) encontra os trechos que citam dispositivos ("inciso I do § 1º deste artigo",
 * "art. 373, § 1º, do CPC", "arts. 5º, inciso XXXII, 170, inciso V, da Constituição Federal")
 * e devolve, para cada trecho, a lista de dispositivos citados ainda sem resolver.
 */
import { CATALOG } from './catalog';
import { intToRoman, norm, romanToInt } from './text';
import type { LawKind, LawMeta, RefItem, RefLawSpec, RefSpan } from './types';

type TokType =
  | 'adct' | 'this' | 'named' | 'lawnum' | 'desteart' | 'refart' | 'artant' | 'artseg' | 'parant'
  | 'artkw' | 'parkw' | 'pu' | 'inckw' | 'alkw' | 'caput' | 'num' | 'roman' | 'letter' | 'conn' | 'sep';

interface Tok { ty: TokType; r: RegExpExecArray; s: number; e: number; year?: number }

const W = '(?![\\wÀ-ú])';
const ACC: Record<string, string> = { a: '[aáàâã]', e: '[eéê]', i: '[ií]', o: '[oóôõ]', u: '[uúü]', c: '[cç]' };

/** Converte um nome de lei em regex tolerante a acentos e espaços. A 1ª letra de cada palavra aceita maiúscula ou minúscula. */
function aliasPattern(alias: string): string {
  if (/^[A-Z0-9/]+$/.test(alias)) return alias.replace(/\//g, '\\/'); // sigla: exata
  return alias
    .split(/\s+/)
    .map((w, wi) =>
      [...w]
        .map((ch, i) => {
          const base = norm(ch);
          if (/[a-z]/.test(base)) {
            const cls = ACC[base] ? ACC[base].slice(1, -1) : base;
            const up = (i === 0 && (wi === 0 || /^[A-ZÁÉÍÓÚÂÊÔÃÕÇ]/.test(w))) ? cls.toUpperCase() : '';
            return '[' + cls + up + ']';
          }
          return ch.replace(/[.*+?^${}()|[\]\\/-]/g, '\\$&');
        })
        .join(''),
    )
    .join('\\s+');
}

const KIND: Record<string, LawKind> = {
  'lei complementar': 'lc', 'decreto-lei': 'dl', 'decreto lei': 'dl', decreto: 'decreto', 'medida provisoria': 'mp',
  'emenda constitucional': 'ec', lei: 'lei',
};

export interface Recognizer {
  scan(text: string): RefSpan[];
  /** Menções a leis fora de qualquer remissão ("todos tipificados no Código Penal:"). */
  lawMentions(text: string): RefLawSpec[];
  /** Tokens e itens de um trecho, para depuração. */
  debug(text: string): { spans: RefSpan[]; toks: string[][] };
}

export function createRecognizer(catalog: LawMeta[] = CATALOG): Recognizer {
  // Nomes e siglas → id. Os mais longos primeiro para "Código de Processo Civil" vencer "Código Civil"… e "CPC" vencer "CP".
  const named: { pat: string; id: string; alias: string }[] = [];
  for (const c of catalog) for (const a of c.aliases ?? []) named.push({ pat: aliasPattern(a), id: c.id, alias: a });
  named.sort((x, y) => y.alias.length - x.alias.length);
  const namedRe = new RegExp(`(?:d[aeo]s?\\s+|n[aeo]s?\\s+|pel[ao]\\s+)?(?:${named.map((n) => '(' + n.pat + ')').join('|')})${W}`, 'y');

  const TK: [TokType, RegExp][] = [
    ['adct', new RegExp(`(?:d[oa]\\s+ADCT${W}|d[aeo]s?\\s+(?:suas\\s+)?Disposi[çc][õo]es\\s+(?:Constitucionais\\s+)?Transit[óo]rias|do\\s+Ato\\s+das\\s+Disposi[çc][õo]es\\s+Constitucionais\\s+Transit[óo]rias)`, 'y')],
    ['this', new RegExp(`(?:dest[ae]|nest[ae]|da\\s+presente|do\\s+presente|na\\s+presente|no\\s+presente)\\s+(?:Lei(?:\\s+Complementar)?|[Cc][óo]digo|Constitui[çc][ãa]o|Consolida[çc][ãa]o|Estatuto|Decreto(?:-Lei)?|Medida\\s+Provis[óo]ria|Ato)${W}`, 'y')],
    ['lawnum', /(?:d[ao]\s+|n[ao]\s+|pel[ao]\s+)?(Lei\s+Complementar|Decreto-Lei|Decreto\s+Lei|Decreto|Medida\s+Provis[óo]ria|Emenda\s+Constitucional|Lei)\s+(?:n\.?\s*[ºo°]\.?\s*|n[úu]mero\s+)?(\d{1,2}\.\d{3}|\d{1,5})(?:\s*,?\s*de\s+(?:\d{1,2}[ºo°]?\s+de\s+[a-zç]+\s+de\s+)?\d{4}|\s*,\s*de\s+\d{1,2}[./]\d{1,2}[./]\d{2,4}|\s*\/\s*\d{2,4})?/y],
    ['named', namedRe],
    ['desteart', /(?:d[eo]ste|n[eo]ste|desse|nesse)\s+artigo/y],
    ['refart', /(?:d[oe]\s+|n[oe]\s+)?(?:mesmo|referido|citado|aludido|mencionado)\s+artigo/y],
    ['artant', /(?:artigo|art\.)\s+(?:anterior|antecedente|precedente)/y],
    ['artseg', /(?:artigo|art\.)\s+seguinte/y],
    ['parant', /par[áa]grafo\s+anterior/y],
    ['artkw', /(?:[Aa]rts?\.|[Aa]rtigos?(?=\s+\d))\s*/y],
    ['parkw', /(?:§§?|[Pp]ar[áa]grafos?(?=\s+\d))\s*/y],
    ['pu', /[Pp]ar[áa]grafo\s+[úu]nico/y],
    ['inckw', /[Ii]ncisos?\s+(?=[IVXLC])/y],
    ['alkw', /[Aa]l[íi]neas?\s+(?=["“'‘]?[a-z]["”'’]?(?:[\s,;.)]|$))/y],
    ['caput', new RegExp(`(?:o\\s+)?["“]?caput["”]?${W}`, 'y')],
    ['num', /(\d{1,3}(?:\.\d{3})+|\d{1,4})(?!\d|\.\d)(?:\s*[ºo°](?![a-zà-ú])(?:\.(?=\s+(?:d[aoe]s?|n[aoe]s?)\s))?)?(?:\s*-\s*([A-Z]{1,2})(?![\wÀ-ú]))?(?!\s*(?:dias?|anos?|meses|m[êe]s|horas?|minutos|vezes|%|salários|reais|por\s+cento|\/\d))(?![\d,.]\d)/y],
    ['roman', /([IVXLC]{1,8})(?![\wÀ-ú])(?:\s*-\s*([A-Z]{1,2})(?![\wÀ-ú]))?/y],
    ['letter', /["“'‘]?([a-z])["”'’]?(?=[\s,;.)]|$)/y],
    ['conn', /(?:d[oa]s?|n[oa]s?|e|ou|o|os|a|ao|aos|à|às|seus?|suas?|at[ée]|c\/c|combinado\s+com|combinados\s+com|todos\s+d[oa]s?|bem\s+como(?:\s+[oa]s?)?|respectivamente|também)(?![\wÀ-ú])/y],
    ['sep', /[\s,]+|;\s*(?=(?:e\s+)?\d)/y],
  ];

  const START = /(?:[Aa]rts?\.\s*\d|(?:mesmo|referido|citado)\s+artigo|[Aa]rtigos?\s+\d|§|[Pp]ar[áa]grafos?\s+(?:[úu]nico|anterior|\d)|[Ii]ncisos?\s+[IVXLC]|[Aa]l[íi]neas?\s+["“'‘]?[a-z](?![a-zà-ú])|caput(?![\wÀ-ú])|(?:artigo|art\.)\s+(?:anterior|antecedente|precedente|seguinte)|(?:d[eo]ste|n[eo]ste|desse|nesse)\s+artigo)/g;

  function parseSpan(t: string, pos: number): { toks: Tok[]; end: number } {
    const toks: Tok[] = [];
    let i = pos;
    let end = pos;
    let mode: string | null = null;
    let sawArt = false;
    while (i < t.length) {
      let hit: { ty: TokType; r: RegExpExecArray } | null = null;
      for (const [ty, re] of TK) {
        re.lastIndex = i;
        const r = re.exec(t);
        if (!r || !r[0]) continue;
        if (ty === 'letter') {
          // Alínea entre aspas logo após o inciso: "art. 159, I, "a"".
          const quotedAfterInc = /^["“'‘]/.test(r[0]) && toks.length > 0 && toks[toks.length - 1].ty === 'roman';
          if (mode !== 'al' && !quotedAfterInc) continue;
          // Letra sem aspas só logo depois de "alínea(s)" ou de outra alínea.
          const pk = toks[toks.length - 1]?.ty;
          if (!/^["“'‘]/.test(r[0]) && pk !== 'alkw' && pk !== 'letter' && pk !== 'conn') continue;
          const pv = toks[toks.length - 1];
          if (pv && pv.ty === 'letter' && /^[eao]$/.test(r[0])) continue; // "a e b": o "e" sem aspas é conjunção
        }
        if (ty === 'num' && mode !== 'par' && !sawArt) continue;
        if (ty === 'sep' && r[0].includes(';') && !sawArt) continue;
        if (ty === 'roman' && !toks.length) continue;
        if (ty === 'roman' && mode === 'al') continue;
        hit = { ty, r };
        break;
      }
      if (!hit) break;
      const L = hit.r[0].length;
      if (hit.ty === 'sep') {
        i += L;
        continue;
      }
      const tok: Tok = { ty: hit.ty, r: hit.r, s: i, e: i + L };
      if (hit.ty === 'named') {
        // "da Constituição de 1967" não é a CF/88.
        const y = /^\s*,?\s*de\s+(\d{4})(?!\d)/.exec(t.slice(i + L));
        if (y) {
          tok.year = +y[1];
          tok.e += y[0].length;
        }
      }
      toks.push(tok);
      if (hit.ty === 'letter') mode = 'al';
      if (hit.ty === 'named' || hit.ty === 'this' || hit.ty === 'lawnum' || hit.ty === 'adct') mode = sawArt ? 'art' : null;
      if (hit.ty.endsWith('kw')) mode = hit.ty.slice(0, -2);
      if (hit.ty === 'roman') mode = mode === 'al' ? mode : 'inc';
      if (hit.ty === 'artkw') sawArt = true;
      if (hit.ty === 'pu' || hit.ty === 'caput') mode = 'par';
      i = tok.e;
      if (hit.ty !== 'conn') end = i;
    }
    while (toks.length && toks[toks.length - 1].ty === 'conn') toks.pop();
    const VAL: TokType[] = ['num', 'roman', 'letter', 'pu', 'caput', 'artant', 'artseg', 'parant', 'desteart', 'refart'];
    if (!toks.some((k) => VAL.includes(k.ty))) return { toks: [], end };
    return { toks, end };
  }

  function lawSpec(tk: Tok): RefLawSpec {
    const r = tk.r;
    switch (tk.ty) {
      case 'this': return { self: true, raw: r[0] };
      case 'adct': return { id: 'cf88', ns: 'ADCT', raw: r[0] };
      case 'named': {
        const k = r.slice(1).findIndex((g) => g != null);
        const meta = catalog.find((c) => c.id === named[k].id);
        if (tk.year && meta?.year && tk.year !== meta.year) return { unknown: true, raw: r[0] + ' de ' + tk.year };
        return { id: named[k].id, raw: r[0] };
      }
      default: {
        const kind = KIND[norm(r[1]).replace(/\s+/g, ' ')] ?? 'lei';
        return { kind, num: r[2].replace(/\./g, ''), raw: r[0] };
      }
    }
  }

  const lawnumRe = TK.find(([t]) => t === 'lawnum')![1];
  const namedLoose = new RegExp(namedRe.source, 'g');
  const lawnumLoose = new RegExp(lawnumRe.source, 'g');

  return {
    scan(text) {
      return scanWith(text).spans;
    },
    lawMentions(text) {
      const spans = scanWith(text).spans;
      const inSpan = (i: number) => spans.some((s) => i >= s.start && i < s.end);
      const out: { i: number; spec: RefLawSpec }[] = [];
      for (const [re, ty] of [[namedLoose, 'named'], [lawnumLoose, 'lawnum']] as const) {
        re.lastIndex = 0;
        let m: RegExpExecArray | null;
        while ((m = re.exec(text))) {
          if (!inSpan(m.index)) out.push({ i: m.index, spec: lawSpec({ ty, r: m, s: m.index, e: m.index + m[0].length }) });
          if (!m[0]) re.lastIndex++;
        }
      }
      return out.sort((x, y) => x.i - y.i).map((x) => x.spec);
    },
    debug(text) {
      return scanWith(text);
    },
  };

  function scanWith(t: string) {
    const spans: RefSpan[] = [];
    const toks: string[][] = [];
    START.lastIndex = 0;
    let m: RegExpExecArray | null;
    let lastArt: { art: string; law?: RefLawSpec } | null = null;
    while ((m = START.exec(t))) {
      const sp = parseSpan(t, m.index);
      if (sp.toks.length) {
        const items = buildItems(sp.toks, lawSpec);
        for (const it of items) {
          if (it.art === 'ref') {
            // "do referido artigo" / "do mesmo artigo": o último artigo citado expressamente no texto.
            if (lastArt) {
              it.art = lastArt.art;
              if (!it.law && lastArt.law) it.law = lastArt.law;
            } else it.art = 'cur';
          } else if (it.art && /^\d/.test(it.art)) lastArt = { art: it.art, law: it.law };
        }
        if (items.length) {
          spans.push({ start: sp.toks[0].s, end: sp.end, items });
          toks.push(sp.toks.map((k) => k.ty + ':' + k.r[0]));
        }
        START.lastIndex = Math.max(sp.end, m.index + 1);
      } else START.lastIndex = m.index + 1;
    }
    return { spans, toks };
  }
}

const RANK: Record<string, number> = { al: 0, inc: 1, par: 2, art: 3 };
type Field = 'al' | 'inc' | 'par' | 'art';

/** Expande intervalos ("arts. 1º a 5º", "incisos I a IV", "alíneas a a c"). */
function expandRange(k: Field, from: string, to: string): string[] | null {
  if (k === 'art' || k === 'par') {
    if (!/^\d+$/.test(from) || !/^\d+$/.test(to)) return null;
    const a = +from, b = +to;
    if (b <= a || b - a > 60) return null;
    return Array.from({ length: b - a - 1 }, (_, i) => String(a + i + 1));
  }
  if (k === 'inc') {
    if (/-/.test(from + to)) return null;
    const a = romanToInt(from), b = romanToInt(to);
    if (b <= a || b - a > 60) return null;
    return Array.from({ length: b - a - 1 }, (_, i) => intToRoman(a + i + 1));
  }
  const a = from.charCodeAt(0), b = to.charCodeAt(0);
  if (b <= a || b - a > 26) return null;
  return Array.from({ length: b - a - 1 }, (_, i) => String.fromCharCode(a + i + 1));
}

/**
 * Converte a sequência de tokens em dispositivos.
 * Lida com as duas ordens ("inciso I do § 1º do art. 18" e "art. 18, § 1º, I"),
 * listas ("incisos II e III do § 1º") e com a lei citada no fim do trecho.
 */
function buildItems(toks: Tok[], lawSpec: (t: Tok) => RefLawSpec): RefItem[] {
  const items: RefItem[] = [];
  let cur: RefItem = {};
  let de = false;
  let grp = 0;
  let mode: string | null = null;
  let range: { k: Field; v: string } | null = null;
  let lastVal: { k: Field; v: string } | null = null;
  let hasArt = false;
  let parPlural = false;
  let parVals = 0;
  /** O item atual foi montado de dentro para fora ("§ 5º do art. 40"): o próximo "§" não herda o artigo. */
  let asc = false;
  /** Houve "e"/"ou" depois do último valor: "inciso VI, a, e do parágrafo anterior" são dois itens. */
  let andSeen = false;
  /** Campos herdados do item anterior; um "do art. X" explícito depois os substitui. */
  let inherited = new Set<Field>();
  const fields = (o: RefItem) => (Object.keys(o) as (keyof RefItem)[]).filter((k): k is Field => k in RANK && o[k] != null);
  const push = () => {
    if (fields(cur).length) items.push(cur);
  };
  const setF = (k: Field, v: string, implied = false) => {
    const and = andSeen;
    const deLocal = de && !implied;
    const d = (de || implied) && !(and && !implied);
    de = false;
    andSeen = false;
    if (cur[k] != null && inherited.has(k) && d) {
      // "o art. 52 e o caput do art. 54-B": o caput é do 54-B, não do 52.
      cur[k] = v;
      inherited.delete(k);
      asc = true;
      return;
    }
    if (cur[k] != null) {
      inherited = new Set();
      push();
      const nc: RefItem = {};
      if (asc && fields(cur).some((kk) => RANK[kk] > RANK[k])) {
        grp = items.length;
      } else for (const kk of fields(cur)) if (RANK[kk] > RANK[k]) nc[kk] = cur[kk];
      asc = false;
      cur = nc;
      cur[k] = v;
      return;
    }
    const inner = fields(cur).some((kk) => RANK[kk] < RANK[k]);
    const outer = fields(cur).some((kk) => RANK[kk] > RANK[k]);
    if (inner && outer) {
      // "art. 195, I e V, e § 12": o § 12 continua no art. 195.
      push();
      const nc: RefItem = {};
      if (!asc) for (const kk of fields(cur)) if (RANK[kk] > RANK[k]) nc[kk] = cur[kk];
      cur = nc;
      grp = items.length;
      asc = false;
      cur[k] = v;
      return;
    }
    if (inner && d) {
      asc = true;
      // "incisos II e III do § 1º": o § 1º vale para todos os itens do grupo.
      cur[k] = v;
      // O artigo citado no fim vale também para os itens anteriores sem artigo
      // ("incisos I e II e do parágrafo único do art. 81").
      for (let j = k === 'art' ? 0 : grp; j < items.length; j++) {
        const it = items[j];
        if (it[k] == null && !fields(it).some((kk) => RANK[kk] >= RANK[k])) it[k] = v;
      }
      return;
    }
    if (inner) {
      push();
      cur = {};
      grp = items.length;
      asc = false;
      cur[k] = v;
      return;
    }
    if (outer && (asc || and || deLocal)) {
      // "parágrafo único do art. 6º e no inciso VI do caput do art. 203": novo item.
      // "arts. 148 e 149-A, no § 3º do art. 158": o "no" também abre item novo.
      push();
      const nc: RefItem = {};
      inherited = new Set();
      if (!asc && !deLocal && cur.art != null && k !== 'art') {
        nc.art = cur.art;
        inherited.add('art');
      }
      cur = nc;
      grp = items.length;
      asc = false;
      cur[k] = v;
      return;
    }
    cur[k] = v;
  };
  const value = (k: Field, v: string, implied = false) => {
    if (range && range.k === k) {
      const mid = expandRange(k, range.v, v);
      if (mid) for (const x of mid) setF(k, x);
    }
    range = null;
    // Obs.: em "art. 1.027, incisos I e II, alínea “a”" a alínea é só do inciso II (o I não tem alíneas).
    setF(k, v, implied);
    lastVal = { k, v };
  };

  for (let ti = 0; ti < toks.length; ti++) {
    const tk = toks[ti];
    const r = tk.r;
    switch (tk.ty) {
      case 'conn':
        if (/^[dn][oa]s?$/.test(r[0])) de = true;
        if (/^(e|ou)$/.test(r[0])) andSeen = true;
        if (/^(a|ao|aos|à|às|at[ée])$/.test(r[0]) && lastVal) range = lastVal;
        break;
      case 'artkw': case 'parkw': case 'inckw': case 'alkw':
        mode = tk.ty.slice(0, -2);
        range = null;
        if (tk.ty === 'artkw') hasArt = true;
        if (tk.ty === 'parkw') {
          parPlural = /^(§§|[Pp]ar[áa]grafos)/.test(r[0]);
          parVals = 0;
        }
        break;
      case 'num': {
        let k: Field = mode === 'par' ? 'par' : 'art';
        // "arts. 39, § 4º, 57, § 7º": com "§" no singular, o número seguinte já é outro artigo.
        const nx = toks[ti + 1]?.ty;
        if (k === 'par' && hasArt && !range && ((!parPlural && parVals >= 1) || (parVals >= 1 && (nx === 'parkw' || nx === 'pu' || nx === 'caput')))) {
          k = 'art';
          mode = 'art';
        }
        if (k === 'par') parVals++;
        value(k, r[1].replace(/\./g, '') + (r[2] ? '-' + r[2] : ''));
        break;
      }
      case 'roman': value('inc', r[1] + (r[2] ? '-' + r[2] : '')); break;
      case 'letter': value('al', r[1]); break;
      case 'pu': value('par', 'pu'); if (hasArt) mode = 'art'; break;
      case 'caput': value('par', 'caput'); if (hasArt) mode = 'art'; break;
      case 'parant': value('par', 'prev'); break;
      case 'artant': value('art', 'prev', true); break;
      case 'artseg': value('art', 'next', true); break;
      case 'desteart': value('art', 'cur', true); break;
      case 'refart': value('art', 'ref', true); break;
      default: {
        // Lei citada: vale para todos os itens anteriores que ainda não têm lei.
        push();
        cur = {};
        const law = lawSpec(tk);
        for (const it of items) if (!it.law) it.law = law;
        grp = items.length;
        lastVal = null;
        range = null;
      }
    }
  }
  push();
  return items;
}

/** Reconhecedor padrão, com o catálogo do acervo. */
let DEFAULT: Recognizer | null = null;
export const recognizer = (): Recognizer => (DEFAULT ??= createRecognizer());
export const scanRefs = (text: string): RefSpan[] => recognizer().scan(text);
