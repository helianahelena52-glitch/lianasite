/** Utilidades de texto: normalização, notas de alteração e numerais. */

/** Minúsculas e sem acentos — para comparar e buscar. */
export const norm = (s: string): string =>
  String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Notas legislativas entre parênteses: "(Redação dada pela Lei nº …)", "(Incluído pela …)", "(Revogado)", "(Vide …)" etc. */
const NOTE_SRC =
  '\\((?:\\s*)(?:Reda[çc][ãa]o|Inclu[íi]d|Vide|Revogad|Renumerad|Vig[êe]ncia|Acrescid|Regulament|Produ[çc][ãa]o\\s+de\\s+efeito|Promulga|Suprimid|Transformad|Convers|Express[ãa]o\\s+(?:suspensa|declarada)|Execu[çc][ãa]o\\s+suspensa|Declarad[ao]|Partes?\\s+mantid|Mantid|Vetad[oa]\\s+pel|Includ|Nova\\s+reda[çc][ãa]o|Texto\\s+(?:compilado|original)|Atualizad|Restabelecid|Retificad|Revigorad|Em\\s+vigor|Prorrogad|Ver\\s+)[^()]*(?:\\([^()]*\\)[^()]*)*\\)';

export const NOTE_RE = (): RegExp => new RegExp(NOTE_SRC, 'gi');

/** Separa o texto do dispositivo das notas de alteração. */
export function splitNotes(raw: string): { text: string; notes: string[] } {
  const notes: string[] = [];
  const text = String(raw || '')
    .replace(NOTE_RE(), (m) => {
      notes.push(m.replace(/\s+/g, ' ').trim());
      return ' ';
    })
    .replace(/\s+/g, ' ')
    .replace(/\s+([.,;:])/g, '$1')
    .trim();
  return { text, notes };
}

/** Texto sem notas. */
export const clean = (t: string): string => splitNotes(t).text;

export const isRevokedNote = (notes: string[]): boolean => notes.some((n) => /^\(\s*revogad/i.test(n));

/** Unidade sem conteúdo útil (revogada ou vetada). */
export const isDeadText = (t: string): boolean => /^\(?\s*(vetad[oa]|revogad[oa]|suprimid[oa])\b/i.test(t.trim()) || !t.trim();

const ROMAN: Record<string, number> = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 };

export function romanToInt(s: string): number {
  let n = 0;
  for (let i = 0; i < s.length; i++) {
    const v = ROMAN[s[i]] ?? 0;
    const nx = ROMAN[s[i + 1]] ?? 0;
    n += v < nx ? -v : v;
  }
  return n;
}

export function intToRoman(n: number): string {
  const t: [number, string][] = [
    [1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'],
    [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I'],
  ];
  let out = '';
  for (const [v, r] of t) while (n >= v) { out += r; n -= v; }
  return out;
}

/** "1" → "1º"; "10" → "10"; "1.015" → "1.015". Até 9 leva ordinal. */
export const ordNum = (n: string): string => (+n.replace(/\./g, '') < 10 ? n + 'º' : n);

/** "1015" → "1.015". */
export const thousands = (n: string): string => n.replace(/(\d)(?=(\d{3})+(?!\d))/g, '$1.');

/** Formata a chave de um artigo para exibição ("1015" → "1.015", "5" → "5º", "54-A" → "54-A"). */
export function artDisplay(key: string): string {
  const m = /^(\d+)(?:-([A-Z]+))?(?:_\d+)?$/.exec(key);
  if (!m) return key;
  return ordNum(thousands(m[1])) + (m[2] ? '-' + m[2] : '');
}

export function parDisplay(n: string): string {
  if (n === 'pu') return 'parágrafo único';
  const m = /^(\d+)(?:-([A-Z]+))?$/.exec(n);
  return m ? '§ ' + ordNum(m[1]) + (m[2] ? '-' + m[2] : '') : '§ ' + n;
}
