/** Formato dos dados estáticos do site (public/data). Compartilhado entre exportação e front-end. */

export interface SiteRef {
  /** Posição do trecho no texto do dispositivo. */
  s: number;
  e: number;
  /** Chaves em SiteChunk.targets (um trecho pode citar vários dispositivos). */
  t: string[];
}

export interface SiteUnit {
  id: string;
  kind: 'art' | 'par' | 'inc' | 'al' | 'item';
  /** 0 caput · 1 parágrafo ou inciso do caput · 2 inciso de parágrafo / alínea · 3 alínea de inciso de parágrafo · 4 item */
  depth: number;
  label: string;
  text: string;
  notes?: string[];
  refs?: SiteRef[];
}

export interface SiteArticle {
  key: string;
  id: string;
  label: string;
  units: SiteUnit[];
  revoked?: boolean;
  orphan?: boolean;
  /** Ids de enunciados ligados a algum dispositivo do artigo. */
  prec?: string[];
  /** Há histórico de alterações para este artigo. */
  hist?: boolean;
  /** Citação de outra lei (texto entre aspas). */
  quote?: string[];
}

export interface SiteTarget {
  ok: boolean;
  label: string;
  /** Link para o texto: lei, artigo e id do dispositivo. */
  law?: string;
  art?: string;
  id?: string;
  /** Texto do dispositivo "pai" (contexto), quando o alvo é inciso/alínea. */
  lead?: string;
  /** Linhas do dispositivo citado: [rótulo, texto]. */
  lines?: [string, string][];
  /** Motivo, quando não resolveu. */
  why?: string;
}

export interface SitePrecedent {
  id: string;
  label: string;
  court: string;
  kind: string;
  text: string;
  status: string;
  units: string[];
}

export interface SiteChunk {
  law: string;
  index: number;
  items: ({ h: number } | SiteArticle)[];
  targets: Record<string, SiteTarget>;
  prec: Record<string, SitePrecedent>;
}

export interface SiteHeading {
  idx: number;
  lv: number;
  text: string;
  /** Artigos (chaves) sob este título, para contagem de lidos. */
  arts: number;
  /** Índice do primeiro artigo (em SiteLawIndex.arts) sob este título. */
  first: number;
}

export interface SiteLawIndex {
  id: string;
  short: string;
  title: string;
  url: string;
  urn?: string;
  date?: string;
  ementa?: string;
  group?: string;
  collectedAt?: string;
  updatedAt?: string;
  preamble: string[];
  headings: SiteHeading[];
  /** [chave, rótulo, bloco, revogado] */
  arts: [string, string, number, 0 | 1][];
  chunks: number;
  /** Para cada artigo: índices (em headings) dos títulos acima. */
  paths: number[][];
}

export interface SiteCatalogEntry {
  id: string;
  short: string;
  title: string;
  group?: string;
  url: string;
  arts: number;
  updatedAt?: string;
  collectedAt?: string;
}

export interface SiteHistoryChange {
  unit: string;
  label: string;
  date: string;
  type: 'added' | 'removed' | 'changed';
  before?: string;
  after?: string;
}
