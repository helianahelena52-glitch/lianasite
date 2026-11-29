/**
 * Cartões e questões gerados a partir da letra da lei e da jurisprudência.
 *
 * Cartões: lacuna (palavra-chave, prazo, número), frente/verso (dispositivo → texto),
 *          súmula (número → enunciado e enunciado → número).
 * Questões: certo/errado (estilo Cebraspe), complete a lacuna, qual é o dispositivo,
 *           qual súmula, e a ligação dispositivo ↔ súmula.
 */
import { alternatives, hash, mutate, pickCloze, shuffle } from './cloze';

/** Dispositivo usado no estudo (public/data/study/<lei>.json). */
export interface StudyUnit {
  id: string;
  law: string;
  /** Chave do artigo ("18", "ADCT-10"). */
  art: string;
  cite: string;
  /** Texto do dispositivo "pai", quando é inciso/alínea. */
  lead?: string;
  text: string;
}

export interface StudyPrecedent {
  id: string;
  label: string;
  court: string;
  text: string;
  status: string;
  units: string[];
}

export type CardType = 'cloze' | 'fb' | 'sum' | 'sumr' | 'custom';

export interface Card {
  id: string;
  type: CardType;
  law: string;
  unit?: string;
  prec?: string;
  label: string;
  lead?: string;
  front: string;
  back: string;
  /** Lacuna: posição do trecho escondido em `back`. */
  blank?: [number, number];
}

export const MIN_TEXT = 25;
/** Dispositivo com conteúdo para estudar (não revogado, não vetado, não só um título "…:"). */
export const studyable = (t: string) => t.length > MIN_TEXT && !/^\(?\s*(vetad|revogad|suprimid)/i.test(t);

export function clozeCard(u: StudyUnit): Card | null {
  if (!studyable(u.text)) return null;
  const cl = pickCloze(u.text, hash(u.id));
  if (!cl) return null;
  const front = u.text.slice(0, cl.s) + '_____' + u.text.slice(cl.s + cl.w.length);
  return { id: `cloze:${u.id}`, type: 'cloze', law: u.law, unit: u.id, label: u.cite, lead: u.lead, front, back: u.text, blank: [cl.s, cl.w.length] };
}

export function frontBackCard(u: StudyUnit): Card | null {
  if (!studyable(u.text) || /:\s*$/.test(u.text)) return null;
  return { id: `fb:${u.id}`, type: 'fb', law: u.law, unit: u.id, label: u.cite, lead: u.lead, front: `O que diz o ${u.cite.replace(/^[^,]+, /, '')}?`, back: u.text };
}

export function precedentCards(p: StudyPrecedent): Card[] {
  if (p.status !== 'vigente') return [];
  return [
    { id: `sum:${p.id}`, type: 'sum', law: 'juris', prec: p.id, label: p.label, front: `Qual é o enunciado da ${p.label}?`, back: p.text },
    { id: `sumr:${p.id}`, type: 'sumr', law: 'juris', prec: p.id, label: 'Qual é a súmula?', front: p.text, back: p.label },
  ];
}

// ---------------- Questões ----------------

export type QType = 'ce' | 'mc' | 'dp' | 'sum' | 'link';

export interface Question {
  key: string;
  type: QType;
  law: string;
  unit?: string;
  prec?: string;
  /** Rótulo acima do enunciado (ex.: "CDC, art. 18, § 1º"). */
  label: string;
  lead?: string;
  stem: string;
  /** Lacuna no enunciado (complete a lacuna). */
  blank?: [number, number];
  options: string[];
  answer: number;
  /** Texto legal (ou enunciado) para a correção, com o trecho em destaque. */
  explain: { text: string; mark?: [number, number]; note: string };
  source: 'auto' | 'user';
  banca?: string;
  ano?: number;
  cargo?: string;
}

const CE = ['Certo', 'Errado'];
const KIND_NOTE = { prazo: 'troca de prazo/número', palavra: 'troca de palavra-chave', sujeito: 'troca de sujeito', negacao: 'negação' };

/** Certo/errado: em ~metade das vezes o texto vem alterado. */
export function questionCE(u: StudyUnit, rnd: () => number): Question | null {
  if (!studyable(u.text)) return null;
  const mt = rnd() < 0.55 ? mutate(u.text, Math.floor(rnd() * 1e9)) : null;
  const base = { key: `ce:${u.id}`, type: 'ce' as const, law: u.law, unit: u.id, label: u.cite, lead: u.lead, options: CE, source: 'auto' as const };
  if (!mt) return { ...base, stem: u.text, answer: 0, explain: { text: u.text, note: 'Certo. O enunciado reproduz a letra da lei.' } };
  return {
    ...base, stem: mt.text, answer: 1,
    explain: { text: u.text, mark: [mt.s, mt.w.length], note: `Errado (${KIND_NOTE[mt.kind]}). A lei diz “${mt.w}”, e não “${mt.to}”.` },
  };
}

/** Complete a lacuna: uma correta e até três distratores. */
export function questionMC(u: StudyUnit, pool: string[], rnd: () => number): Question | null {
  if (!studyable(u.text)) return null;
  const cl = pickCloze(u.text, Math.floor(rnd() * 1e9));
  if (!cl) return null;
  const al = alternatives(cl, pool, rnd);
  if (al.length < 2) return null;
  const options = shuffle([cl.w, ...al], rnd);
  return {
    key: `mc:${u.id}`, type: 'mc', law: u.law, unit: u.id, label: u.cite, lead: u.lead,
    stem: u.text.slice(0, cl.s) + '_____' + u.text.slice(cl.s + cl.w.length), blank: [cl.s, 5],
    options, answer: options.indexOf(cl.w), explain: { text: u.text, mark: [cl.s, cl.w.length], note: `A lei diz “${cl.w}”.` }, source: 'auto',
  };
}

/** Qual é o dispositivo? Alternativas de outros artigos da mesma lei. */
export function questionDP(u: StudyUnit, pool: StudyUnit[], rnd: () => number): Question | null {
  if (!studyable(u.text)) return null;
  const others = shuffle(pool.filter((x) => x.law === u.law && x.art !== u.art && studyable(x.text)), rnd);
  const seen = new Set([u.cite]);
  const opts = others.map((o) => o.cite).filter((c) => !seen.has(c) && seen.add(c)).slice(0, 3);
  if (opts.length < 2) return null;
  const options = shuffle([u.cite, ...opts], rnd);
  return {
    key: `dp:${u.id}`, type: 'dp', law: u.law, unit: u.id, label: 'Qual dispositivo diz isto?', stem: u.text,
    options, answer: options.indexOf(u.cite), explain: { text: u.text, note: `É o ${u.cite}.` }, source: 'auto',
  };
}

/** Qual súmula? (enunciado → número) */
export function questionSum(p: StudyPrecedent, all: StudyPrecedent[], rnd: () => number): Question | null {
  const others = shuffle(all.filter((x) => x.id !== p.id && x.status === 'vigente'), rnd).sort((a, b) => Number(b.court === p.court) - Number(a.court === p.court)).slice(0, 3);
  if (others.length < 2) return null;
  const options = shuffle([p.label, ...others.map((o) => o.label)], rnd);
  return {
    key: `sum:${p.id}`, type: 'sum', law: 'juris', prec: p.id, label: 'Qual súmula tem este enunciado?', stem: p.text,
    options, answer: options.indexOf(p.label), explain: { text: p.text, note: `É a ${p.label}.` }, source: 'auto',
  };
}

/** Ligação súmula ↔ dispositivo: a qual dispositivo a súmula se refere? */
export function questionLink(p: StudyPrecedent, units: Map<string, StudyUnit>, pool: StudyUnit[], rnd: () => number): Question | null {
  const target = p.units.map((id) => units.get(id)).find(Boolean);
  if (!target) return null;
  const others = shuffle(pool.filter((x) => x.law === target.law && x.art !== target.art), rnd);
  const seen = new Set([target.cite]);
  const opts = others.map((o) => o.cite).filter((c) => !seen.has(c) && seen.add(c)).slice(0, 3);
  if (opts.length < 2) return null;
  const options = shuffle([target.cite, ...opts], rnd);
  return {
    key: `link:${p.id}`, type: 'link', law: target.law, unit: target.id, prec: p.id, label: `A ${p.label} interpreta qual dispositivo?`, stem: p.text,
    options, answer: options.indexOf(target.cite), explain: { text: target.text, note: `${p.label} → ${target.cite}.` }, source: 'auto',
  };
}

/** Palavras longas do conjunto (para distratores de lacuna). */
export function wordPool(units: StudyUnit[]): string[] {
  const s = new Set<string>();
  for (const u of units) for (const w of u.text.match(/[A-Za-zÀ-ú]{9,}/g) ?? []) s.add(w.toLowerCase());
  return [...s];
}

export interface GenOptions {
  types: QType[];
  n: number;
  rnd: () => number;
}

/** Monta uma lista de questões variadas a partir dos dispositivos e súmulas do escopo. */
export function generateQuestions(units: StudyUnit[], precs: StudyPrecedent[], unitIndex: Map<string, StudyUnit>, opts: GenOptions): Question[] {
  const { rnd, n } = opts;
  const pool = wordPool(units);
  const out: Question[] = [];
  const usedUnits = new Set<string>();
  const unitTypes = opts.types.filter((t) => t === 'ce' || t === 'mc' || t === 'dp');
  const precTypes = opts.types.filter((t) => t === 'sum' || t === 'link');
  const us = shuffle(units.filter((u) => studyable(u.text)), rnd);
  const ps = shuffle(precs.filter((p) => p.status === 'vigente'), rnd);
  let ui = 0, pi = 0, tries = 0;
  while (out.length < n && tries++ < n * 12) {
    const usePrec = precTypes.length && ps.length && (!unitTypes.length || rnd() < precTypes.length / opts.types.length);
    let q: Question | null = null;
    if (usePrec) {
      const p = ps[pi++ % ps.length];
      const t = precTypes[Math.floor(rnd() * precTypes.length)];
      q = t === 'sum' ? questionSum(p, precs, rnd) : questionLink(p, unitIndex, units, rnd);
    } else if (unitTypes.length && us.length) {
      const u = us[ui++ % us.length];
      if (usedUnits.has(u.id) && ui < us.length * 2) continue;
      const t = unitTypes[Math.floor(rnd() * unitTypes.length)];
      q = t === 'ce' ? questionCE(u, rnd) : t === 'mc' ? questionMC(u, pool, rnd) ?? questionCE(u, rnd) : questionDP(u, units, rnd);
      if (q) usedUnits.add(u.id);
    }
    if (q && !out.some((x) => x.key === q!.key)) out.push(q);
  }
  return out;
}
