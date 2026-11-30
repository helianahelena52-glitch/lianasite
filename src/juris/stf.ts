/**
 * Adaptador do STF (portal.stf.jus.br/jurisprudencia/sumariosumulas.asp).
 *   base=30 → Súmulas; base=26 → Súmulas Vinculantes.
 * A página de lista traz número, situação e o link da página do enunciado.
 *
 * Observação: o firewall do STF bloqueia IPs que fazem muitas requisições (HTTP 403).
 * O coletor espera alguns segundos entre páginas e para no primeiro bloqueio.
 */
import type { PrecedentStatus } from './precedents';

export const STF_BASE = 'https://portal.stf.jus.br/jurisprudencia/';

export interface StfListItem {
  number: number;
  status: PrecedentStatus;
  url: string;
}

export function parseStfList(html: string): StfListItem[] {
  const out: StfListItem[] = [];
  const re = /<a[^>]*href="(sumariosumulas\.asp\?base=\d+&(?:amp;)?sumula=\d+)"[^>]*>\s*S[úu]mula(?:\s+Vinculante)?\s+(\d+)\s*(?:<em>\s*\((cancelad[ao]|superad[ao]|revisad[ao])\)\s*<\/em>)?/gi;
  let m: RegExpExecArray | null;
  const page = html.replace(/&nbsp;/g, ' '); // parte dos links usa "Súmula&nbsp;351"
  while ((m = re.exec(page))) {
    const st = m[3]?.toLowerCase();
    out.push({
      number: +m[2],
      status: st ? ((st.slice(0, -1) + 'a') as PrecedentStatus) : 'vigente',
      url: STF_BASE + m[1].replace('&amp;', '&'),
    });
  }
  return out;
}

/** Blocos que vêm depois do enunciado na página (jurisprudência, teses, rodapé). */
const AFTER = /(?:Tese em outro julgado|Jurisprud[êe]ncia selecionada|Precedentes? [Rr]epresentativos?|Teses? de (?:Repercuss[ãa]o Geral|Controle Concentrado)|Teses? definidas? em|Aplica[çc][ãa]o (?:em julgados|das S[úu]mulas)|Aplica[çc][ãa]o em\s*$|\[\s*Tese definida|Observa[çc][ãa]o\s*&#9679;|Mapa do Site)/;

/** Deixa só o enunciado e lê a situação marcada no fim dele, ex.: "(revogada)". "Alterada" continua em vigor. */
export function cleanStfText(raw: string): { text: string; status?: PrecedentStatus } {
  let text = raw.split(AFTER)[0]
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
    .replace(/"\s+([^"]*?)\s+"/g, '"$1"')
    .replace(/\s+/g, ' ')
    .trim();
  let status: PrecedentStatus | undefined;
  const m = /\s*\(\s*(cancelad|revogad|superad|alterad|revisad)a\s*\)$/i.exec(text);
  if (m) {
    text = text.slice(0, m.index);
    const word = m[1].toLowerCase();
    if (word !== 'alterad' && word !== 'revisad') status = `${word}a` as PrecedentStatus;
  }
  // Número reservado, sem enunciado.
  if (/est[áa] pendente de publica[çc][ãa]o/i.test(text)) text = '';
  return { text, ...(status && { status }) };
}

/**
 * Extrai o enunciado da página de uma súmula. A estrutura exata não pôde ser conferida (bloqueio 403
 * durante o desenvolvimento), então a extração é tolerante: procura o bloco após "Enunciado"/"Súmula N".
 */
export function parseStfDetail(html: string, number: number): { text?: string; status?: PrecedentStatus; legislation?: string } {
  const text = html
    .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<br\s*\/?>|<\/(p|div|h\d|li)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .split('\n')
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  let i = text.findIndex((l) => /^Enunciado\b/i.test(l));
  if (i < 0) i = text.findIndex((l) => new RegExp(`^S[úu]mula(?:\\s+Vinculante)?\\s+${number}\\b`, 'i').test(l));
  if (i < 0) return {};
  const body: string[] = [];
  for (const l of text.slice(i + 1)) {
    if (/^(Data de Aprova|Fonte de Publica|Refer[êe]ncia Legislativa|Precedentes|Observa[çc])/i.test(l)) break;
    body.push(l);
  }
  const li = text.findIndex((l) => /^Refer[êe]ncia Legislativa/i.test(l));
  const legislation = li >= 0 ? text.slice(li + 1, li + 6).join(' ') : undefined;
  const clean = cleanStfText(body.join(' '));
  return { text: clean.text || undefined, status: clean.status, legislation };
}
