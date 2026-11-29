/**
 * Parser de leis: texto (uma linha por bloco, como sai de htmlToText) → estrutura
 * Parte/Livro/Título/Capítulo/Seção → Artigo → Parágrafo → Inciso → Alínea.
 */
import { isDeadText, isRevokedNote, norm, ordNum, romanToInt, splitNotes } from './text';
import type { Alinea, Artigo, Heading, IndexedLaw, Inciso, LawMeta, Paragrafo, ParsedLaw } from './types';

const ORD = '\\s*(?:[ºo°ª]|\\.º)?';
export const RE = {
  // A letra do dispositivo vem colada ao hífen ("Art. 1º-A", "§ 2º-B"); "§ 1º - O Presidente" não é "§ 1º-O".
  art: new RegExp(`^Art(?:igo)?\\.?\\s*(\\d{1,3}(?:\\.\\d{3})*)${ORD}(?:\\s?-([A-Z]{1,2})(?![\\wÀ-ú]))?\\s*[.\\-–—:]?\\s*(.*)$`),
  par: new RegExp(`^§\\s*(\\d+)${ORD}(?:\\s?-([A-Z]{1,2})(?![\\wÀ-ú]))?\\s*[.\\-–—:]?\\s*(.*)$`),
  pu: /^Par[áa]grafo\s+[úu]nico\s*[.\-–—:]?\s*(.*)$/i,
  inc: /^([IVXLCDM]{1,8})(?:-([A-Z]{1,2})(?![\wÀ-ú]))?\s*[-–—]\s*(.*)$/,
  /** Inciso sem travessão ("II processar e julgar…"): só aceito se for o próximo da sequência. */
  incNoDash: /^([IVXLCDM]{1,8})\s+([a-zà-ú].*)$/,
  al: /^([a-z])\)\s*(.*)$/,
  item: /^(\d{1,2})[.)]\s+(.*)$/,
  head: /^(PARTE|LIVRO|T[ÍI]TULO|CAP[ÍI]TULO|SE[ÇC][ÃA]O|Se[çc][ãa]o|SUBSE[ÇC][ÃA]O|Subse[çc][ãa]o|Livro|T[íi]tulo|Cap[íi]tulo|Parte)(?![A-Za-zÀ-ú])\.?\s*(.*)$/,
  adct: /^ATO\s+DAS\s+DISPOSI[ÇC][ÕO]ES\s+CONSTITUCIONAIS\s+TRANSIT[ÓO]RIAS/i,
  end: /^(?:(Bras[íi]lia|Rio de Janeiro|Capital Federal),?\s+(?:em\s+)?\d|Ulysses\s+Guimar[ãa]es\s*$)/,
  skip: /^(Este texto n[ãa]o substitui|\*+$|[.,;:\s–—-]+$)/i,
};

const HLV: Record<string, number> = { parte: 0, livro: 1, titulo: 2, capitulo: 3, secao: 4, subsecao: 5 };

const OPEN_Q = /^["“”'‘]/;
/** Fim de bloco citado: aspas de fechamento, opcionalmente seguidas de (NR)/(AC) e ponto. */
const CLOSE_Q = /["”’]\s*(?:\((?:NR|AC|VETADO)\))?\s*[.;,]?\s*(?:\([^()]*\))?\s*$|\((?:NR|AC)\)\s*\.?\s*$/;

function headLevel(word: string): number {
  return HLV[norm(word)] ?? 5;
}

/** Número sem sentido de rótulo ("I", "ÚNICO", "1º") — o nome do título vem na linha seguinte. */
const bareHead = (rest: string) => /^(?:[IVXLCDM]+|[ÚU]NIC[OA]|\d+)?[º°]?\.?(?:-[A-Z])?$/i.test(rest.trim());

export interface ParseOptions {
  /** Interromper na assinatura (Brasília, …). Padrão: true. */
  stopAtSignature?: boolean;
  /**
   * Criar marcadores "(Revogado)" para lacunas na numeração (artigo inteiro tachado na fonte).
   * Só faz sentido para a lei completa; desligado por padrão (trechos colados pelo usuário têm lacunas).
   */
  fillGaps?: boolean;
}

function nextInc(c: { inc: Inciso[] }, n: string): boolean {
  const last = c.inc[c.inc.length - 1];
  return romanToInt(n) === (last ? romanToInt(last.n.split('-')[0]) + 1 : 1);
}

/** Converte o texto da lei em estrutura. Mantém as notas de alteração separadas do texto. */
export function parseLaw(raw: string, meta: LawMeta, opts: ParseOptions = {}): ParsedLaw {
  const stopAtSignature = opts.stopAtSignature ?? true;
  const lines = raw
    .replace(/\r/g, '')
    .split('\n')
    .map((l) => l.replace(/[ \t ]+/g, ' ').trim())
    .filter(Boolean);
  const law: ParsedLaw = { ...meta, items: [], preamble: [], dup: 0 };
  type Unit = { text: string; notes?: string[] };
  let art: Artigo | null = null;
  let par: Paragrafo | null = null;
  let inc: Inciso | null = null;
  let al: Alinea | null = null;
  let last: Unit | null = null;
  let ns = '';
  let pend: Heading | null = null;
  let quoting = 0;
  let sawAdct = false;
  let restarted = false;

  for (const line of lines) {
    if (RE.skip.test(line)) continue;

    // Bloco citado (redação dada a outra lei): fica no artigo como citação.
    if (quoting) {
      art?.quote?.push(line);
      if (CLOSE_Q.test(line) || ++quoting > 400) quoting = 0;
      continue;
    }
    if (art && last && OPEN_Q.test(line) && /:\s*(\([^()]*\))?\s*$/.test(last.text)) {
      (art.quote ??= []).push(line);
      quoting = CLOSE_Q.test(line) && !/^["“]\s*$/.test(line) ? 0 : 1;
      continue;
    }

    if (RE.end.test(line) && art && meta.annexBody && !restarted) {
      // Os artigos do ato que aprova o anexo vão para o preâmbulo; a lei de verdade começa agora.
      for (const x of law.items) if (x.t === 'a') law.preamble.push(x.label + ' ' + x.text);
      law.preamble.push(line);
      law.items = [];
      art = par = inc = al = null;
      last = pend = null;
      restarted = true;
      continue;
    }
    if (RE.end.test(line) && art) {
      // Na CF, o ADCT vem depois da assinatura do corpo permanente.
      if (stopAtSignature && (meta.id !== 'cf88' || sawAdct)) break;
      pend = null;
      last = null;
      continue;
    }
    if (RE.adct.test(line) && law.items.some((x) => x.t === 'a')) {
      ns = 'ADCT';
      sawAdct = true;
      law.items.push({ t: 'h', lv: 0, text: 'ATO DAS DISPOSIÇÕES CONSTITUCIONAIS TRANSITÓRIAS' });
      art = par = inc = al = null;
      last = pend = null;
      continue;
    }

    let m: RegExpExecArray | null;
    if (/^Art(igo)?\.?\s*\d/.test(line) && (m = RE.art.exec(line))) {
      const n = m[1] + (m[2] ? '-' + m[2] : '');
      const key = (ns ? ns + '-' : '') + n.replace(/\./g, '');
      const a: Artigo = {
        t: 'a', n, key, ns,
        label: (ns ? 'ADCT, ' : '') + 'Art. ' + ordNum(m[1]) + (m[2] ? '-' + m[2] : ''),
        text: m[3] || '', notes: [], inc: [], par: [],
      };
      // Mesma numeração repetida em sequência = versão antiga seguida da nova.
      if (art && art.key === key) {
        law.items[law.items.lastIndexOf(art)] = a;
        law.dup++;
      } else law.items.push(a);
      art = a;
      par = inc = al = null;
      last = a;
      pend = null;
      continue;
    }

    if ((m = RE.head.exec(line)) && !(art && /^[a-zà-ú]/.test(m[2] || 'X') && !/^(?:PARTE|LIVRO|T[ÍI]TULO|CAP[ÍI]TULO|SE[ÇC][ÃA]O|SUBSE[ÇC][ÃA]O)/.test(line))) {
      const h: Heading = { t: 'h', lv: headLevel(m[1]), text: splitNotes(line).text };
      law.items.push(h);
      pend = bareHead(splitNotes(m[2]).text) ? h : null;
      last = null;
      continue;
    }
    if (pend && !RE.par.test(line) && !RE.pu.test(line) && !(art && RE.inc.test(line)) && !/^\(/.test(line)) {
      pend.text += ' — ' + splitNotes(line).text;
      pend = null;
      continue;
    }
    if (pend && /^\(/.test(line)) continue; // nota de alteração do próprio título
    pend = null;

    if (!art) {
      law.preamble.push(line);
      continue;
    }

    if ((m = RE.par.exec(line)) || (m = RE.pu.exec(line))) {
      const isPU = !line.startsWith('§');
      const p: Paragrafo = isPU
        ? { n: 'pu', label: 'Parágrafo único', text: m[1] || '', notes: [], inc: [] }
        : { n: m[1] + (m[2] ? '-' + m[2] : ''), label: '§ ' + ordNum(m[1]) + (m[2] ? '-' + m[2] : ''), text: m[3] || '', notes: [], inc: [] };
      const lp = art.par[art.par.length - 1];
      if (lp && lp.n === p.n) {
        art.par[art.par.length - 1] = p;
        law.dup++;
      } else art.par.push(p);
      par = p;
      inc = al = null;
      last = p;
      continue;
    }

    if ((m = RE.inc.exec(line)) || ((m = RE.incNoDash.exec(line)) && nextInc(par || art, m[1]))) {
      if (m.length === 3) m = [m[0], m[1], undefined, m[2]] as unknown as RegExpExecArray;
      const c = par || art;
      const i: Inciso = { n: m[1] + (m[2] ? '-' + m[2] : ''), text: m[3] || '', notes: [], al: [] };
      const li = c.inc[c.inc.length - 1];
      if (li && li.n === i.n) {
        c.inc[c.inc.length - 1] = i;
        law.dup++;
      } else c.inc.push(i);
      inc = i;
      al = null;
      last = i;
      continue;
    }

    if (inc && (m = RE.al.exec(line))) {
      const x: Alinea = { n: m[1], text: m[2] || '', notes: [] };
      const la = inc.al[inc.al.length - 1];
      if (la && la.n === x.n) {
        inc.al[inc.al.length - 1] = x;
        law.dup++;
      } else inc.al.push(x);
      al = x;
      last = x;
      continue;
    }

    // Alínea direto no caput ou no parágrafo, sem inciso (CLT): só se for a próxima letra da sequência.
    if (!inc && (m = RE.al.exec(line))) {
      const c: { al?: Alinea[] } = par || art;
      const list = (c.al ??= []);
      const lastAl = list[list.length - 1];
      const ok = lastAl ? m[1].charCodeAt(0) === lastAl.n.charCodeAt(0) + 1 || m[1] === lastAl.n : m[1] === 'a';
      if (ok) {
        const x: Alinea = { n: m[1], text: m[2] || '', notes: [] };
        if (lastAl && lastAl.n === x.n) {
          list[list.length - 1] = x;
          law.dup++;
        } else list.push(x);
        al = x;
        last = x;
        continue;
      }
      if (!list.length) delete c.al;
    }

    if (al && (m = RE.item.exec(line))) {
      const it = { n: m[1], text: m[2], notes: [] as string[] };
      (al.items ??= []).push(it);
      last = it;
      continue;
    }

    // Linha toda em maiúsculas e curta: rubrica/epígrafe solta (ex.: "DISPOSIÇÕES GERAIS").
    if (line.length < 150 && /[A-ZÀ-Ú]{3}/.test(line) && !/[a-zà-ú]/.test(splitNotes(line).text) && splitNotes(line).text) {
      law.items.push({ t: 'h', lv: 5, text: splitNotes(line).text });
      last = null;
      continue;
    }

    if (last) last.text += ' ' + line;
  }

  finalize(law, opts.fillGaps ?? false);
  return law;
}

/** Separa notas, marca revogados, calcula caminhos no sumário e extrai a ementa. */
function finalize(law: ParsedLaw, fillGaps: boolean) {
  const fix = (u: { text: string; notes: string[] }): boolean => {
    const { text, notes } = splitNotes(u.text);
    u.text = text;
    u.notes = notes;
    if (!text && isRevokedNote(notes)) u.text = '(Revogado)';
    return isDeadText(u.text);
  };
  // Artigos inteiramente tachados (inclusive o rótulo) somem do texto. Para "ir para o art. 945"
  // mostrar "revogado" em vez de "não encontrado", criamos um marcador para cada buraco na numeração.
  for (let k = fillGaps ? law.items.length - 1 : 0; k > 0; k--) {
    const x = law.items[k];
    if (x.t !== 'a') continue;
    let j = k - 1;
    while (j >= 0 && law.items[j].t !== 'a') j--;
    if (j < 0) continue;
    const prev = law.items[j] as Artigo;
    const pn = /^\d+$/.test(prev.n.replace(/\./g, '')) ? +prev.n.replace(/\./g, '') : NaN;
    const cn = +(/^[\d.]+/.exec(x.n)?.[0] ?? '').replace(/\./g, '');
    if (prev.ns !== x.ns || !(cn - pn > 1 && cn - pn <= 30)) continue;
    const stubs: Artigo[] = [];
    for (let n = pn + 1; n < cn; n++) {
      const ns = x.ns;
      const disp = n >= 1000 ? String(n).replace(/(\d)(?=(\d{3})+$)/, '$1.') : String(n);
      stubs.push({ t: 'a', n: disp, key: (ns ? ns + '-' : '') + n, ns, label: (ns ? 'ADCT, ' : '') + 'Art. ' + ordNum(disp),
        text: '(Revogado)', notes: ['(Texto integralmente tachado na fonte oficial)'], inc: [], par: [], revoked: true, stub: true });
    }
    law.items.splice(j + 1, 0, ...stubs);
  }
  // Rótulos que sobraram de texto tachado ("I -", "a)", "§ 3º" sem conteúdo) são descartados.
  const empty = (u: { text: string; notes?: string[] }) => !splitNotes(u.text).text && !(u.notes && u.notes.length) && !/\(/.test(u.text);
  for (const x of law.items) {
    if (x.t !== 'a') continue;
    const pruneInc = (list: Inciso[]) => {
      for (const i of list) i.al = i.al.filter((a) => !(empty(a) && !(a.items ?? []).length));
      return list.filter((i) => !(empty(i) && !i.al.length));
    };
    x.inc = pruneInc(x.inc);
    for (const p of x.par) p.inc = pruneInc(p.inc);
    for (const c of [x, ...x.par]) if (c.al) c.al = c.al.filter((a) => !empty(a));
    x.par = x.par.filter((p) => !(empty(p) && !p.inc.length));
  }
  const stack: number[] = [];
  const levels: number[] = [];
  law.items.forEach((x, idx) => {
    if (x.t === 'h') {
      while (levels.length && levels[levels.length - 1] >= x.lv) {
        levels.pop();
        stack.pop();
      }
      levels.push(x.lv);
      stack.push(idx);
      return;
    }
    x.path = [...stack];
    if (x.stub) return;
    const dead = fix(x);
    let allDead = dead;
    for (const c of [x, ...x.par]) for (const a of c.al ?? []) fix(a);
    for (const i of x.inc) {
      allDead = fix(i) && allDead;
      for (const a of i.al) {
        fix(a);
        for (const it of a.items ?? []) fix(it);
      }
    }
    for (const p of x.par) {
      allDead = fix(p) && allDead;
      for (const i of p.inc) {
        fix(i);
        for (const a of i.al) {
          fix(a);
          for (const it of a.items ?? []) fix(it);
        }
      }
    }
    if (dead && (allDead || /revogad/i.test(x.text))) x.revoked = /revogad/i.test(x.text) || undefined;
  });
  const em = law.preamble.find((l) => /^(Disp[õo]e|Institui|Altera|Estabelece|Regula|Aprova|Cria|Define|Organiza|Regulamenta|Consolida|Introduz|Acrescenta)\b/.test(l));
  if (em) law.ementa = splitNotes(em).text;
}

/** Cria artMap/arts e garante chaves únicas. */
export function indexLaw<T extends ParsedLaw>(law: T): T & IndexedLaw {
  const l = law as T & IndexedLaw;
  l.arts = law.items.filter((x): x is Artigo => x.t === 'a');
  l.artMap = {};
  for (const a of l.arts) {
    let k = a.key;
    if (l.artMap[k]) {
      let j = 2;
      while (l.artMap[k + '_' + j]) j++;
      k = a.key = k + '_' + j;
    }
    l.artMap[k] = a;
  }
  return l;
}

/** Quantos dispositivos (caput, parágrafos, incisos, alíneas) a lei tem. */
export function countUnits(law: ParsedLaw): number {
  let n = 0;
  for (const x of law.items) {
    if (x.t !== 'a') continue;
    n += 1 + (x.al?.length ?? 0);
    for (const i of x.inc) n += 1 + i.al.length;
    for (const p of x.par) {
      n += 1 + (p.al?.length ?? 0);
      for (const i of p.inc) n += 1 + i.al.length;
    }
  }
  return n;
}
