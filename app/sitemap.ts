import type { MetadataRoute } from 'next';
import { getCatalog } from '@/lib/data';
import { SITE_URL } from '@/lib/site-url';

export const dynamic = 'force-static';

/** Sem o endereço do site (build local), o mapa sai vazio: o sitemap exige URLs completas. */
export default function sitemap(): MetadataRoute.Sitemap {
  if (!SITE_URL) return [];
  const pages = ['/', '/leis/', '/juris/', '/busca/', '/estudo/', '/flashcards/', '/questoes/', '/privacidade/'];
  return [...pages, ...getCatalog().map((l) => `/lei/${l.id}/`)].map((p) => ({ url: SITE_URL + p }));
}
