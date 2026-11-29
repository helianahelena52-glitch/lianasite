/** Coleta no Planalto: baixar → decodificar → remover tachado → parser. Roda no Node. */
import { DOMParser } from 'linkedom';
import { decodePage, htmlToText, preparePlanaltoHtml } from '../core/html';
import { indexLaw, parseLaw } from '../core/parser';
import type { IndexedLaw, LawMeta, ParsedLaw } from '../core/types';

const UA = 'Mozilla/5.0 (compatible; VadeMecumVivo/0.1; coleta de legislacao publica)';

export async function fetchBytes(url: string, tries = 4): Promise<Uint8Array> {
  let last: unknown;
  for (let k = 0; k < tries; k++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'text/html,*/*' }, redirect: 'follow' });
      if (!r.ok) throw new Error(`HTTP ${r.status} em ${url}`);
      return new Uint8Array(await r.arrayBuffer());
    } catch (e) {
      last = e;
      await new Promise((res) => setTimeout(res, 1500 * 2 ** k));
    }
  }
  throw last;
}

export function textFromHtmlBytes(bytes: Uint8Array): string {
  const html = preparePlanaltoHtml(decodePage(bytes));
  const doc = new DOMParser().parseFromString(html, 'text/html') as unknown as Parameters<typeof htmlToText>[0];
  return htmlToText(doc);
}

export function lawFromHtmlBytes(bytes: Uint8Array, meta: LawMeta): IndexedLaw {
  return indexLaw(parseLaw(textFromHtmlBytes(bytes), meta, { fillGaps: true }));
}

/** Forma gravada em disco (sem os índices, que são recriados ao carregar). */
export function serializeLaw(law: ParsedLaw | IndexedLaw): ParsedLaw {
  const { arts: _a, artMap: _m, ...rest } = law as IndexedLaw;
  return rest;
}
