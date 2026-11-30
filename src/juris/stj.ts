/**
 * Súmulas do STJ a partir do PDF oficial "Enunciados das Súmulas do STJ" (VerbetesSTJ.pdf), baixado
 * pelo navegador (o site bloqueia acesso automatizado). Recebe o texto do `pdftotext -raw`.
 *
 * Cada verbete começa em "SÚMULA 123 VEJA MAIS" (canceladas, revogadas e alteradas trazem a situação no título),
 * segue o enunciado e a referência "(TERCEIRA SEÇÃO, julgado em …)". O que vem depois são observações.
 */
import { precedentId, type Precedent, type PrecedentStatus } from './precedents';

export const STJ_PDF = 'https://scon.stj.jus.br/docs_internet/jurisprudencia/tematica/download/SU/Verbetes/VerbetesSTJ.pdf';

const HEADER = /^\W*S[ÚU]MULA\s+(\d+)\s*(?:\(\s*S[ÚU]MULA\s+(CANCELADA|REVOGADA|SUPERADA|ALTERADA)\s*\)\s*)?VEJA MAIS\s*$/;
const NOISE = /^(?:scon\.stj\.jus\.br\/\S*\s+\d+|Enunciados das|S[úu]mulas do STJ)$/;
const CITATION = /\(\s*(?:S[ÚU]MULA\s+\d+\s*,\s*)?(?:(?:PRIMEIRA|SEGUNDA|TERCEIRA)\s+SE[ÇC][ÃA]O|CORTE\s+ESPECIAL)\b/i;

/** Junta as linhas do PDF; palavra composta partida no hífen ("mão-de-/obra") volta sem espaço. */
const join = (lines: string[]) => lines.reduce((s, l) => (!s ? l : /\p{L}-$/u.test(s) ? s + l : `${s} ${l}`), '').replace(/\s+/g, ' ').trim();

export function parseStjVerbetes(raw: string): Precedent[] {
  const blocks: { number: number; status: PrecedentStatus; lines: string[] }[] = [];
  for (const line of raw.split(/[\r\n\f]+/).map((l) => l.trim())) {
    if (!line || NOISE.test(line)) continue;
    const m = HEADER.exec(line);
    if (m) blocks.push({ number: +m[1], // "Alterada": o PDF traz a redação nova, que está em vigor (a anterior fica nas observações).
      status: !m[2] || m[2] === 'ALTERADA' ? 'vigente' : (m[2].toLowerCase() as PrecedentStatus), lines: [] });
    else blocks.at(-1)?.lines.push(line);
  }
  return blocks.map(({ number, status, lines }) => {
    const body = join(lines);
    const cite = CITATION.exec(body);
    if (!cite) throw new Error(`Súmula ${number} do STJ: referência do julgamento não encontrada — o formato do PDF mudou?`);
    const text = body.slice(0, cite.index).trim();
    if (!text) throw new Error(`Súmula ${number} do STJ sem enunciado.`);
    const d = /julgad[ao]\s+em\s+(\d{1,2})\/(\d{1,2})\/(\d{4})/i.exec(body.slice(cite.index));
    const date = d ? `${d[3]}-${d[2].padStart(2, '0')}-${d[1].padStart(2, '0')}` : undefined;
    return { id: precedentId('STJ', 'sumula', number), court: 'STJ', kind: 'sumula', number, text, status, ...(date && { date }), source: STJ_PDF, refs: [] };
  });
}
