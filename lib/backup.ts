/**
 * Backup do progresso: formato do arquivo e a junção de dois estados (funções puras, testadas).
 * A chave da API do Claude nunca entra no backup (fica fora do estado).
 */
import type { Answer, Highlight, UserState } from './store';

export interface BackupFile {
  app: 'vade-mecum-vivo';
  v: 1;
  exportedAt: string;
  state: UserState;
}

export function makeBackup(state: UserState, now = new Date()): BackupFile {
  return { app: 'vade-mecum-vivo', v: 1, exportedAt: now.toISOString(), state };
}

/** Lê um backup (formato novo, ou o JSON do estado puro da versão anterior / do protótipo). */
export function parseBackup(text: string): UserState {
  let o: unknown;
  try {
    o = JSON.parse(text);
  } catch {
    throw new Error('O arquivo não é um backup válido (JSON ilegível).');
  }
  const b = o as Partial<BackupFile> & Partial<UserState>;
  const st = (b.app === 'vade-mecum-vivo' ? b.state : b) as Partial<UserState> | undefined;
  if (!st || typeof st !== 'object' || st.v !== 1 || typeof st.read !== 'object') throw new Error('O arquivo não é um backup do Vade Mecum Vivo.');
  return st as UserState;
}

const unionHl = (a: Highlight[] = [], b: Highlight[] = []) => {
  const out = [...a];
  for (const h of b) if (!out.some((x) => x.s === h.s && x.e === h.e)) out.push(h);
  return out.sort((x, y) => x.s - y.s);
};

/**
 * Junta o backup ao estado atual sem perder nada:
 * lidos (data mais antiga), anotações (a atual vence; se vazia, a do backup), favoritos/mais cobrados (união),
 * grifos (união), cartões (o revisado por último), respostas (união), erros (o maior), questões e cartões próprios (união).
 * Preferências e "continuar de onde parou" ficam as do aparelho atual.
 */
export function mergeStates(cur: UserState, inc: UserState): UserState {
  const read = { ...inc.read };
  for (const [k, d] of Object.entries(cur.read)) read[k] = read[k] && read[k] < d ? read[k] : d;
  const bulk: Record<string, 1> = {};
  // Marcação em lote só se as duas fontes concordam ou só uma marcou como lote.
  for (const k of Object.keys(read)) if ((cur.read[k] ? cur.bulk?.[k] : true) && (inc.read[k] ? inc.bulk?.[k] : true)) bulk[k] = 1;
  const hl: UserState['hl'] = { ...inc.hl };
  for (const [k, v] of Object.entries(cur.hl)) hl[k] = unionHl(v, inc.hl?.[k]);
  const cards = { ...inc.cards };
  for (const [k, c] of Object.entries(cur.cards ?? {})) if (!cards[k] || cards[k].last <= c.last) cards[k] = c;
  const seen = new Set<string>();
  const answers: Answer[] = [];
  for (const a of [...(inc.answers ?? []), ...(cur.answers ?? [])].sort((x, y) => x.at.localeCompare(y.at))) {
    const id = `${a.key}|${a.at}`;
    if (!seen.has(id)) {
      seen.add(id);
      answers.push(a);
    }
  }
  const errs = { ...inc.errs };
  for (const [k, n] of Object.entries(cur.errs ?? {})) errs[k] = Math.max(n, errs[k] ?? 0);
  return {
    ...cur,
    read,
    bulk,
    notes: { ...inc.notes, ...cur.notes },
    fav: { ...inc.fav, ...cur.fav },
    hot: { ...inc.hot, ...cur.hot },
    hl,
    cards,
    cardEdits: { ...inc.cardEdits, ...cur.cardEdits },
    custom: { ...inc.custom, ...cur.custom },
    suspended: { ...inc.suspended, ...cur.suspended },
    answers: answers.slice(-5000),
    errs,
    myQuestions: { ...inc.myQuestions, ...cur.myQuestions },
    last: cur.last ?? inc.last,
    settings: cur.settings,
  };
}

/** Resumo para mostrar antes de importar. */
export function summarize(s: UserState) {
  return {
    read: Object.keys(s.read ?? {}).length,
    notes: Object.keys(s.notes ?? {}).length,
    highlights: Object.values(s.hl ?? {}).reduce((n, l) => n + l.length, 0),
    cards: Object.keys(s.cards ?? {}).length,
    answers: (s.answers ?? []).length,
    myQuestions: Object.keys(s.myQuestions ?? {}).length,
  };
}
