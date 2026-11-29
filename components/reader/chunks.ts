'use client';
import type { SiteChunk } from '@/src/site/types';

const cache = new Map<string, Promise<SiteChunk>>();

/** Busca um bloco de artigos (com cache). */
export function loadChunk(law: string, k: number): Promise<SiteChunk> {
  const key = `${law}/${k}`;
  let p = cache.get(key);
  if (!p) {
    p = fetch(`/data/laws/${law}/${k}.json`).then((r) => {
      if (!r.ok) throw new Error(`Falha ao carregar ${key}`);
      return r.json() as Promise<SiteChunk>;
    });
    p.catch(() => cache.delete(key));
    cache.set(key, p);
  }
  return p;
}

export function primeChunk(c: SiteChunk) {
  cache.set(`${c.law}/${c.index}`, Promise.resolve(c));
}

/** "18" | "1.015" | "54-A" | "54a" | "adct 10" → chave do artigo. */
export function parseArtInput(v: string): string {
  const s = v.trim().toUpperCase();
  const adct = /ADCT/.test(s);
  const m = /(\d[\d.]*)\s*[º°O]?\s*-?\s*([A-Z])?\b/.exec(s.replace(/ADCT/, ''));
  if (!m) return '';
  return (adct ? 'ADCT-' : '') + m[1].replace(/\./g, '') + (m[2] ? '-' + m[2] : '');
}

/** "cdc:art18:p1:iI" → "18"; "cf88:adct:art10" → "ADCT-10". */
export function artKeyFromUnit(id: string): string | null {
  const m = /^[a-z0-9_]+(:adct)?:art([0-9]+(?:-[A-Z]+)?(?:_\d+)?)/.exec(id);
  return m ? (m[1] ? 'ADCT-' : '') + m[2] : null;
}
