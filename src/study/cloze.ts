/**
 * Lacunas e alterações de texto para flashcards e questões (a partir do protótipo, ampliado).
 *
 * - pickCloze: escolhe o trecho a esconder (prazo/número > palavra-chave > palavra longa)
 * - alternatives: distratores plausíveis para múltipla escolha
 * - mutate: altera o texto no estilo Cebraspe (troca de prazo, de palavra-chave, de sujeito ou negação)
 */
import { norm } from '../core/text';

export type ClozeKind = 'num' | 'key' | 'subject' | 'word';
export interface Cloze { s: number; w: string; k: ClozeKind }
export type MutationKind = 'prazo' | 'palavra' | 'sujeito' | 'negacao';
export interface Mutation { s: number; w: string; to: string; kind: MutationKind; text: string }

const NUMW = '(?:um|uma|dois|duas|três|quatro|cinco|seis|sete|oito|nove|dez|onze|doze|treze|quatorze|catorze|quinze|dezesseis|dezessete|dezoito|dezenove|vinte|trinta|quarenta|cinquenta|sessenta|setenta|oitenta|noventa|cem|cento|duzentos|trezentos|quatrocentos|quinhentos|\\d+)';
const UNITS = '(?:dias?(?:\\s+[úu]teis)?|anos?|meses|m[êe]s|horas?|minutos|semanas?|quintos|ter[çc]os|quartos|vezes|sal[áa]rios[- ]m[íi]nimos)';
export const RX_NUM = () =>
  new RegExp(
    `(?<![\\wÀ-ú])(?:${NUMW}(?:\\s+e\\s+${NUMW})*(?:\\s*\\([^)]{1,40}\\))?\\s+${UNITS})(?![\\wÀ-ú])|(?<![\\wÀ-ú])(?:dobro|triplo|metade|qu[áa]druplo)(?![\\wÀ-ú])|\\d+(?:,\\d+)?\\s?%|(?<![\\wÀ-ú])(?:maioria\\s+(?:absoluta|simples|relativa)|dois\\s+ter[çc]os|tr[êe]s\\s+quintos|um\\s+ter[çc]o)(?![\\wÀ-ú])`,
    'gi',
  );

/** Pares de troca (palavra-chave): cada termo vira o outro. */
export const PAIRS: [string, string][] = [
  ['independentemente da existência de culpa', 'mediante a verificação de culpa'],
  ['solidariamente', 'subsidiariamente'], ['objetivamente', 'subjetivamente'], ['objetiva', 'subjetiva'],
  ['poderá', 'deverá'], ['vedado', 'permitido'], ['vedada', 'permitida'], ['facultativo', 'obrigatório'], ['facultativa', 'obrigatória'],
  ['privativamente', 'concorrentemente'], ['exclusiva', 'concorrente'], ['privativa', 'comum'],
  ['absoluta', 'relativa'], ['nulidade', 'anulabilidade'], ['nulo', 'anulável'], ['nulas', 'anuláveis'],
  ['decadência', 'prescrição'], ['decadencial', 'prescricional'], ['prescreve', 'decai'],
  ['culpa exclusiva', 'culpa concorrente'], ['dolo', 'culpa'], ['dolosa', 'culposa'], ['doloso', 'culposo'],
  ['reclusão', 'detenção'], ['aumentada', 'diminuída'], ['agravam', 'atenuam'],
  ['ao autor', 'ao réu'], ['constitutivo', 'extintivo'], ['alternativamente', 'cumulativamente'],
  ['indisponível', 'disponível'], ['por escrito', 'verbalmente'], ['de ofício', 'a requerimento da parte'],
  ['caráter público', 'caráter privado'], ['pessoa natural', 'pessoa jurídica'], ['pessoa física', 'pessoa jurídica'],
  ['aparentes', 'ocultos'], ['vício oculto', 'vício aparente'], ['fornecedor imediato', 'fabricante'],
  ['decisão fundamentada', 'decisão irrecorrível'], ['destinatário final', 'intermediário'],
  ['dispensável', 'indispensável'], ['cumuláveis', 'inacumuláveis'], ['efeito suspensivo', 'efeito devolutivo'],
  ['aplicação imediata', 'aplicação diferida'], ['dois turnos', 'turno único'], ['harmônicos', 'subordinados'],
  ['integral e gratuita', 'parcial e onerosa'], ['inafiançável', 'afiançável'], ['imprescritível', 'prescritível'],
  ['efetivo', 'comissionado'], ['estável', 'vitalício'], ['vitaliciedade', 'estabilidade'],
  ['lei complementar', 'lei ordinária'], ['decreto', 'lei'], ['tácita', 'expressa'], ['expressamente', 'tacitamente'],
  ['interlocutórias', 'definitivas'], ['sentença', 'acórdão'], ['monocrática', 'colegiada'],
  ['dobro', 'triplo'], ['metade', 'um terço'],
];

/** Sujeitos (órgãos, autoridades, entes): troca por outro do mesmo grupo. */
export const SUBJECTS: string[][] = [
  ['Presidente da República', 'Vice-Presidente da República', 'Ministro de Estado', 'Procurador-Geral da República'],
  ['Congresso Nacional', 'Senado Federal', 'Câmara dos Deputados'],
  ['Supremo Tribunal Federal', 'Superior Tribunal de Justiça', 'Tribunal Superior do Trabalho', 'Tribunal de Contas da União'],
  ['União', 'Estados', 'Municípios', 'Distrito Federal'],
  ['Ministério Público', 'Defensoria Pública', 'Advocacia-Geral da União'],
  ['juiz', 'tribunal', 'relator'],
  ['fornecedor', 'consumidor'], ['empregador', 'empregado'], ['locador', 'locatário'], ['credor', 'devedor'],
];

/** Palavras-chave que valem uma lacuna mesmo sem par de troca. */
export const KEYS = [...new Set([
  ...PAIRS.flat(), ...SUBJECTS.flat(),
  'inversão do ônus da prova', 'hipossuficiente', 'verossímil', 'engano justificável', 'repetição do indébito',
  'dignidade da pessoa humana', 'soberania', 'cidadania', 'pluralismo político', 'direito adquirido', 'coisa julgada',
  'ato jurídico perfeito', 'devido processo legal', 'razoável duração do processo', 'contraditório', 'ampla defesa',
  'tutelas provisórias', 'litispendência', 'preclusão', 'trânsito em julgado', 'boa-fé', 'função social',
])];

/** Procura uma palavra/expressão inteira (sem acentos, sem maiúsculas). */
export function findWord(hay: string, needle: string, from = 0): number {
  let j = from - 1;
  while ((j = hay.indexOf(needle, j + 1)) >= 0) {
    const b = hay[j - 1], a = hay[j + needle.length];
    if (!(b && /[a-z0-9]/.test(b)) && !(a && /[a-z0-9]/.test(a))) return j;
  }
  return -1;
}

const capLike = (orig: string, w: string) => (/^[A-ZÀ-Ú]/.test(orig) ? w[0].toUpperCase() + w.slice(1) : w);

/** Candidatos a lacuna, na ordem de preferência. */
export function clozeCandidates(text: string): Cloze[] {
  const c: Cloze[] = [];
  const re = RX_NUM();
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) c.push({ s: m.index, w: m[0], k: 'num' });
  if (c.length) return c;
  const nt = norm(text);
  for (const k of KEYS) {
    const j = findWord(nt, norm(k));
    if (j >= 0) c.push({ s: j, w: text.substr(j, k.length), k: SUBJECTS.flat().includes(k) ? 'subject' : 'key' });
  }
  // Prefere as expressões mais longas e não sobrepostas.
  c.sort((a, b) => b.w.length - a.w.length);
  const keep = c.filter((x, i) => !c.slice(0, i).some((y) => x.s < y.s + y.w.length && y.s < x.s + x.w.length));
  if (keep.length) return keep.sort((a, b) => a.s - b.s);
  const wr = /[A-Za-zÀ-ú]{9,}/g;
  while ((m = wr.exec(text))) c.push({ s: m.index, w: m[0], k: 'word' });
  return c;
}

export function pickCloze(text: string, seed: number): Cloze | null {
  const c = clozeCandidates(text);
  return c.length ? c[Math.abs(seed) % c.length] : null;
}

const DAYS = ['cinco', 'sete', 'dez', 'quinze', 'trinta', 'sessenta', 'noventa', 'cento e oitenta'];
const YEARS = ['dois', 'três', 'cinco', 'dez', 'vinte'];
const DIG = ['3', '5', '7', '10', '15', '30', '60', '90'];
const EXTENSO: Record<string, string> = { '3': 'três', '5': 'cinco', '7': 'sete', '10': 'dez', '15': 'quinze', '30': 'trinta', '60': 'sessenta', '90': 'noventa' };
const QUORUM = ['maioria absoluta', 'maioria simples', 'dois terços', 'três quintos', 'um terço'];

/** Outros valores para um prazo/número ("trinta dias" → "noventa dias"…). */
export function numAlts(w: string): string[] {
  if (/%/.test(w)) return ['1%', '2%', '5%', '10%', '20%', '50%'].filter((x) => x !== w.replace(/\s/g, ''));
  if (QUORUM.some((q) => norm(q) === norm(w))) return QUORUM.filter((q) => norm(q) !== norm(w)).map((q) => capLike(w, q));
  const m = new RegExp(`^(${NUMW}(?:\\s+e\\s+${NUMW})*)(\\s*\\([^)]*\\))?(\\s+.+)$`, 'i').exec(w);
  if (!m) return ['dobro', 'triplo', 'metade', 'quádruplo'].filter((x) => x !== w.toLowerCase());
  const pool = /\d/.test(m[1]) ? DIG : /ano/i.test(m[3]) ? YEARS : DAYS;
  // "5 (cinco) anos" → "3 (três) anos": mantém o número por extenso coerente.
  const paren = (x: string) => (m[2] && /^\d+$/.test(x) && EXTENSO[x] ? ` (${EXTENSO[x]})` : m[2] && !/\d/.test(m[1]) ? '' : m[2] ?? '');
  return pool.filter((x) => norm(x) !== norm(m[1])).map((x) => capLike(m[1], x) + paren(x) + m[3]);
}

/** Troca de palavra-chave ou de sujeito para um termo. */
export function swapsFor(w: string): string[] {
  const nw = norm(w);
  const out: string[] = [];
  for (const [a, b] of PAIRS) {
    if (norm(a) === nw) out.push(b);
    if (norm(b) === nw) out.push(a);
  }
  for (const g of SUBJECTS) if (g.some((x) => norm(x) === nw)) out.push(...g.filter((x) => norm(x) !== nw));
  return [...new Set(out)].map((x) => capLike(w, x));
}

/** Distratores para a lacuna: valores vizinhos, pares de troca e palavras do mesmo texto-base. */
export function alternatives(cl: Cloze, pool: string[], rnd: () => number): string[] {
  let o: string[] = [];
  if (cl.k === 'num') o = numAlts(cl.w);
  else {
    o = swapsFor(cl.w);
    const wc = cl.w.split(/\s+/).length;
    const extra = (cl.k === 'word' ? pool.filter((x) => Math.abs(x.length - cl.w.length) <= 4) : KEYS.filter((x) => Math.abs(x.split(/\s+/).length - wc) <= 1))
      .filter((x) => norm(x) !== norm(cl.w));
    o.push(...shuffle(extra, rnd).slice(0, 8));
  }
  const seen = new Set([norm(cl.w)]);
  return o.filter((x) => !seen.has(norm(x)) && seen.add(norm(x))).slice(0, 3);
}

const NEG = /(?<![\wÀ-ú])(não\s+)(poderá|poderão|será|serão|pode|podem|há|haverá|se\s+aplica|se\s+aplicam|incide|incidem|excluirá|prejudicará|é|são)(?![\wÀ-ú])/i;
const POS = /(?<![\wÀ-ú])(poderá|poderão|será|serão|incide|incidem|é\s+vedad[oa]|é\s+obrigatóri[oa]|deverá|deverão)(?![\wÀ-ú])/i;

/** Todas as alterações possíveis do texto, para questões certo/errado. */
export function mutations(text: string): Mutation[] {
  const out: Mutation[] = [];
  const add = (s: number, w: string, to: string, kind: MutationKind) => out.push({ s, w, to, kind, text: text.slice(0, s) + to + text.slice(s + w.length) });
  const re = RX_NUM();
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const a = numAlts(m[0]);
    if (a.length) add(m.index, m[0], a[0], 'prazo');
  }
  const nt = norm(text);
  for (const [a, b] of PAIRS)
    for (const [x, y] of [[a, b], [b, a]]) {
      const j = findWord(nt, norm(x));
      if (j >= 0 && !out.some((o) => j < o.s + o.w.length && o.s < j + x.length)) add(j, text.substr(j, x.length), capLike(text.substr(j, x.length), y), 'palavra');
    }
  for (const g of SUBJECTS)
    for (const x of g) {
      const j = findWord(nt, norm(x));
      if (j >= 0 && !out.some((o) => j < o.s + o.w.length && o.s < j + x.length)) {
        const orig = text.substr(j, x.length);
        add(j, orig, capLike(orig, g.find((y) => y !== x)!), 'sujeito');
        break;
      }
    }
  const neg = NEG.exec(text);
  if (neg) add(neg.index, neg[0], neg[2], 'negacao');
  else {
    const pos = POS.exec(text);
    if (pos) add(pos.index, pos[0], 'não ' + pos[0], 'negacao');
  }
  return out;
}

export function mutate(text: string, seed: number): Mutation | null {
  const c = mutations(text);
  return c.length ? c[Math.abs(seed) % c.length] : null;
}

// ---------- aleatoriedade reprodutível ----------
/** Gerador pseudoaleatório com semente (mulberry32), para questões reprodutíveis e testáveis. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle<T>(a: T[], rnd: () => number): T[] {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
}

export const hash = (s: string) => {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
};
