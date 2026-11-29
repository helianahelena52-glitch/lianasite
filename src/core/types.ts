/** Tipos compartilhados entre parser, motor de remissões, coleta e front-end. */

export type LawKind = 'cf' | 'lei' | 'lc' | 'dl' | 'decreto' | 'mp' | 'ec';

/** Metadados de uma lei no catálogo. */
export interface LawMeta {
  /** id curto e estável usado nos ids de dispositivo (ex.: "cdc", "cf88", "l8112"). */
  id: string;
  /** Nome curto exibido nos rótulos (ex.: "CDC", "Lei 8.112/90"). */
  short: string;
  title: string;
  kind: LawKind;
  /** Número sem pontos (ex.: "8078"). "CF" para a Constituição. */
  number: string;
  year?: number;
  /** Página oficial no Planalto. */
  url: string;
  /** Nomes e siglas pelos quais outras leis a citam (além de "Lei nº <número>"). */
  aliases?: string[];
  /** URN LexML, quando conhecida. */
  urn?: string;
  /**
   * O texto da lei é o anexo que vem depois da assinatura do ato que o aprova
   * (ex.: CLT — o Decreto-Lei 5.452 tem 2 artigos e "aprova a Consolidação… que a este acompanha").
   */
  annexBody?: boolean;
  /** Grupo para organizar o acervo. */
  group?: 'constituicao' | 'codigo' | 'estatuto' | 'lei';
}

/** Nota de alteração legislativa, guardada à parte do texto. */
export type Notes = string[];

export interface Alinea {
  n: string;
  text: string;
  notes: Notes;
  /** Itens numerados ("1.", "2.") dentro da alínea, quando houver. */
  items?: { n: string; text: string; notes: Notes }[];
}

export interface Inciso {
  n: string;
  text: string;
  notes: Notes;
  al: Alinea[];
}

export interface Paragrafo {
  /** "pu" para parágrafo único; "1", "2-A"… para os numerados. */
  n: string;
  label: string;
  text: string;
  notes: Notes;
  inc: Inciso[];
  /** Alíneas direto no parágrafo, sem inciso (comum na CLT). */
  al?: Alinea[];
}

export interface Heading {
  t: 'h';
  /** 0 parte, 1 livro, 2 título, 3 capítulo, 4 seção, 5 subseção/outros. */
  lv: number;
  text: string;
}

export interface Artigo {
  t: 'a';
  /** Número como aparece (ex.: "1.015", "54-A"). */
  n: string;
  /** Chave única na lei (ex.: "1015", "54-A", "ADCT-10"). */
  key: string;
  /** Namespace: "" para o corpo da lei, "ADCT" para o Ato das Disposições Transitórias. */
  ns: string;
  label: string;
  text: string;
  notes: Notes;
  inc: Inciso[];
  /** Alíneas direto no caput, sem inciso (ex.: CLT, art. 482). */
  al?: Alinea[];
  par: Paragrafo[];
  /** Texto citado entre aspas (redação dada a outra lei). Não vira dispositivo desta lei. */
  quote?: string[];
  /** Índices (em law.items) dos títulos/capítulos acima deste artigo. */
  path?: number[];
  revoked?: boolean;
  /** Artigo cujo caput foi tachado na fonte, mas os parágrafos não (o parser o recria com aviso). */
  orphan?: boolean;
  /** Marcador criado pelo parser para artigo totalmente tachado na fonte. */
  stub?: boolean;
}

export type LawItem = Heading | Artigo;

export interface ParsedLaw extends LawMeta {
  preamble: string[];
  ementa?: string;
  items: LawItem[];
  /** Quantas versões antigas repetidas foram descartadas. */
  dup: number;
}

export interface IndexedLaw extends ParsedLaw {
  arts: Artigo[];
  artMap: Record<string, Artigo>;
}

/** Referência a um dispositivo, ainda sem resolver (saída do reconhecedor). */
export interface RefLawSpec {
  self?: boolean;
  id?: string;
  ns?: string;
  kind?: LawKind;
  num?: string;
  /** Lei citada que não dá para identificar (ex.: "Constituição de 1967"). */
  unknown?: boolean;
  /** Trecho que identificou a lei (para mensagens). */
  raw?: string;
}

export interface RefItem {
  law?: RefLawSpec;
  /** número do artigo, "cur" (deste artigo) ou "prev" (artigo anterior). */
  art?: string;
  /** número do parágrafo, "pu", "caput" ou "prev" (parágrafo anterior). */
  par?: string;
  inc?: string;
  al?: string;
}

export interface RefSpan {
  start: number;
  end: number;
  items: RefItem[];
}

/** Contexto em que o texto citante está. */
export interface RefContext {
  law: string;
  art?: string;
  ns?: string;
  par?: string | null;
  /** Inciso onde o texto está (para "alínea a" sem inciso indicado). */
  inc?: string | null;
  /** Lei declarada no caput ("crimes tipificados no Código Penal:"), padrão para remissões sem lei nos incisos. */
  defaultLaw?: RefLawSpec;
}

export type MissingReason =
  | 'law-unknown'
  | 'law-not-in-collection'
  | 'art-not-found'
  | 'par-not-found'
  | 'inc-not-found'
  | 'al-not-found'
  | 'no-article';

export interface ResolvedTarget {
  ok: true;
  lawId: string;
  unitId: string;
  artKey: string;
  par?: string;
  inc?: string;
  al?: string;
  label: string;
}

export interface MissingTarget {
  ok: false;
  lawId?: string;
  label: string;
  reason: MissingReason;
  why: string;
}

export type Target = ResolvedTarget | MissingTarget;
