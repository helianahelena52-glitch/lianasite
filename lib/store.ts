'use client';
/**
 * Estado do usuário no navegador (lidos, anotações, favoritos, mais cobrados, grifos, preferências).
 * Hoje persiste em localStorage; a etapa 6 troca o armazenamento (IndexedDB + sincronização) sem mudar esta API.
 */
import { useSyncExternalStore } from 'react';
import { review, type CardState, type Rating } from '@/src/study/fsrs';

export type HlColor = 'yellow' | 'green' | 'blue' | 'pink';
export interface Highlight { s: number; e: number; c: HlColor }
export interface Settings { size: number; theme: 'auto' | 'light' | 'dark'; focus: boolean; /** Meta diária de artigos. */ goal: number }

export interface UserState {
  v: 1;
  /** id do artigo → data em que foi marcado como lido (AAAA-MM-DD). */
  read: Record<string, string>;
  /** Artigos marcados em lote ("marcar lei inteira"): contam no progresso, não na meta do dia. */
  bulk: Record<string, 1>;
  /** id do dispositivo → anotação. */
  notes: Record<string, string>;
  fav: Record<string, 1>;
  hot: Record<string, 1>;
  hl: Record<string, Highlight[]>;
  last?: { law: string; art: string; label: string };
  settings: Settings;
  // ----- estudo (etapa 5) -----
  /** id do cartão → estado no agendador (FSRS). */
  cards: Record<string, CardState>;
  /** Texto editado de um cartão gerado (id → frente/verso). */
  cardEdits: Record<string, { front: string; back: string }>;
  /** Cartões criados pelo usuário. */
  custom: Record<string, CustomCard>;
  /** Cartões suspensos (não aparecem nas revisões). */
  suspended: Record<string, 1>;
  /** Respostas às questões (as mais recentes; limitado). */
  answers: Answer[];
  /** Caderno de erros: dispositivo (ou súmula) → vezes que errou desde o último acerto. */
  errs: Record<string, number>;
  /** Banco de questões próprias. */
  myQuestions: Record<string, MyQuestion>;
}

export interface CustomCard { id: string; front: string; back: string; law?: string; unit?: string; created: string }
export interface Answer { key: string; type: string; law: string; unit?: string; prec?: string; ok: boolean; at: string; ms?: number; exam?: string }
export interface MyQuestion {
  id: string;
  banca?: string;
  ano?: number;
  cargo?: string;
  law?: string;
  unit?: string;
  stem: string;
  /** 'ce' = certo/errado; 'mc' = múltipla escolha. */
  kind: 'ce' | 'mc';
  options: string[];
  answer: number;
  comment?: string;
  created: string;
}

const KEY = 'vmv:user';
const EMPTY: UserState = {
  v: 1, read: {}, bulk: {}, notes: {}, fav: {}, hot: {}, hl: {}, settings: { size: 17, theme: 'auto', focus: false, goal: 10 },
  cards: {}, cardEdits: {}, custom: {}, suspended: {}, answers: [], errs: {}, myQuestions: {},
};
const MAX_ANSWERS = 5000;

let state: UserState = EMPTY;
let loaded = false;
const subs = new Set<() => void>();

function load() {
  if (loaded || typeof window === 'undefined') return;
  loaded = true;
  try {
    const raw = window.localStorage.getItem(KEY);
    if (raw) state = { ...EMPTY, ...JSON.parse(raw), settings: { ...EMPTY.settings, ...JSON.parse(raw).settings } };
  } catch {
    /* navegador sem armazenamento: segue em memória */
  }
}

function commit(next: UserState) {
  state = next;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* sem armazenamento disponível */
  }
  subs.forEach((f) => f());
}

export const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

function subscribe(f: () => void) {
  load();
  subs.add(f);
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) {
      loaded = false;
      load();
      subs.forEach((g) => g());
    }
  };
  window.addEventListener('storage', onStorage);
  return () => {
    subs.delete(f);
    window.removeEventListener('storage', onStorage);
  };
}

export function getState(): UserState {
  load();
  return state;
}

/** Hook: lê uma fatia do estado e re-renderiza quando ela muda. */
export function useUser<T>(sel: (s: UserState) => T): T {
  return useSyncExternalStore(subscribe, () => sel(getState()), () => sel(EMPTY));
}

const set = (f: (s: UserState) => UserState) => commit(f(getState()));
const toggle = (m: Record<string, 1>, id: string) => {
  const n = { ...m };
  if (n[id]) delete n[id];
  else n[id] = 1;
  return n;
};

export const actions = {
  /** Marca/desmarca artigos. `bulk` = marcação em lote (não conta na meta do dia). */
  setRead(ids: string[], on: boolean, bulk = false) {
    set((s) => {
      const read = { ...s.read };
      const b = { ...s.bulk };
      for (const id of ids) {
        if (on) {
          if (read[id]) continue;
          read[id] = today();
          if (bulk) b[id] = 1;
          else delete b[id];
        } else {
          delete read[id];
          delete b[id];
        }
      }
      return { ...s, read, bulk: b };
    });
  },
  setNote(id: string, text: string) {
    set((s) => {
      const notes = { ...s.notes };
      if (text.trim()) notes[id] = text.trim();
      else delete notes[id];
      return { ...s, notes };
    });
  },
  toggleFav: (id: string) => set((s) => ({ ...s, fav: toggle(s.fav, id) })),
  toggleHot: (id: string) => set((s) => ({ ...s, hot: toggle(s.hot, id) })),
  addHighlight(unit: string, h: Highlight) {
    set((s) => {
      // Grifo novo substitui os que ele cobre.
      const list = (s.hl[unit] ?? []).filter((x) => x.e <= h.s || x.s >= h.e);
      return { ...s, hl: { ...s.hl, [unit]: [...list, h].sort((a, b) => a.s - b.s) } };
    });
  },
  removeHighlight(unit: string, at: number) {
    set((s) => {
      const list = (s.hl[unit] ?? []).filter((x) => !(x.s <= at && at < x.e));
      const hl = { ...s.hl, [unit]: list };
      if (!list.length) delete hl[unit];
      return { ...s, hl };
    });
  },
  setLast: (last: UserState['last']) => set((s) => (s.last?.art === last?.art && s.last?.law === last?.law ? s : { ...s, last })),
  setSettings: (p: Partial<Settings>) => set((s) => ({ ...s, settings: { ...s.settings, ...p } })),
  // ----- flashcards -----
  rateCard: (id: string, g: Rating) => set((s) => ({ ...s, cards: { ...s.cards, [id]: review(s.cards[id], g, today()) } })),
  editCard: (id: string, front: string, back: string) => set((s) => ({ ...s, cardEdits: { ...s.cardEdits, [id]: { front, back } } })),
  resetCardEdit(id: string) {
    set((s) => {
      const cardEdits = { ...s.cardEdits };
      delete cardEdits[id];
      return { ...s, cardEdits };
    });
  },
  saveCustomCard(c: Omit<CustomCard, 'created'> & { created?: string }) {
    set((s) => ({ ...s, custom: { ...s.custom, [c.id]: { ...c, created: c.created ?? today() } } }));
  },
  deleteCustomCard(id: string) {
    set((s) => {
      const custom = { ...s.custom };
      const cards = { ...s.cards };
      delete custom[id];
      delete cards[`custom:${id}`];
      return { ...s, custom, cards };
    });
  },
  toggleSuspend: (id: string) => set((s) => ({ ...s, suspended: toggle(s.suspended, id) })),
  // ----- questões -----
  answer(a: Omit<Answer, 'at'>) {
    set((s) => {
      const errs = { ...s.errs };
      const k = a.unit ?? a.prec;
      if (k) {
        if (a.ok) delete errs[k];
        else errs[k] = (errs[k] ?? 0) + 1;
      }
      const answers = [...s.answers, { ...a, at: new Date().toISOString() }].slice(-MAX_ANSWERS);
      return { ...s, answers, errs };
    });
  },
  clearErr(k: string) {
    set((s) => {
      const errs = { ...s.errs };
      delete errs[k];
      return { ...s, errs };
    });
  },
  saveMyQuestion: (q: MyQuestion) => set((s) => ({ ...s, myQuestions: { ...s.myQuestions, [q.id]: q } })),
  deleteMyQuestion(id: string) {
    set((s) => {
      const myQuestions = { ...s.myQuestions };
      delete myQuestions[id];
      return { ...s, myQuestions };
    });
  },
  /** Backup / restauração (exportar e importar JSON). */
  exportJson: () => JSON.stringify(getState()),
  importJson(json: string) {
    const o = JSON.parse(json) as Partial<UserState>;
    if (o.v !== 1) throw new Error('Arquivo de backup inválido.');
    commit({ ...EMPTY, ...o, settings: { ...EMPTY.settings, ...o.settings } });
  },
};
