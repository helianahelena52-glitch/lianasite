/**
 * Repetição espaçada com FSRS (Free Spaced Repetition Scheduler, versão 4.5),
 * com os parâmetros padrão publicados. Intervalos em dias (o app trabalha com datas, não horas).
 *
 * Notas: 1 = Errei · 2 = Difícil · 3 = Bom · 4 = Fácil.
 */

export type Rating = 1 | 2 | 3 | 4;

export interface CardState {
  /** Próxima revisão (AAAA-MM-DD). */
  due: string;
  /** Estabilidade (dias até a lembrança cair para 90%). */
  s: number;
  /** Dificuldade (1 a 10). */
  d: number;
  reps: number;
  lapses: number;
  /** Última revisão (AAAA-MM-DD). */
  last: string;
  /** Primeira revisão (AAAA-MM-DD) — para o limite de cartões novos por dia. */
  first?: string;
}

export const W = [0.4872, 1.4003, 3.7145, 13.8206, 5.1618, 1.2298, 0.8975, 0.031, 1.6474, 0.1367, 1.0461, 2.1072, 0.0793, 0.3246, 1.587, 0.2272, 2.8755];
const DECAY = -0.5;
const FACTOR = 19 / 81;
export const RETENTION = 0.9;
const MAX_INTERVAL = 3650;

const clampD = (d: number) => Math.min(10, Math.max(1, d));
const d0 = (g: Rating) => clampD(W[4] - (g - 3) * W[5]);

/** Probabilidade de lembrar depois de t dias com estabilidade s. */
export const retrievability = (t: number, s: number) => (1 + (FACTOR * t) / s) ** DECAY;

/** Intervalo (dias) para atingir a retenção desejada. */
export function intervalFor(s: number, retention = RETENTION): number {
  const i = (s / FACTOR) * (retention ** (1 / DECAY) - 1);
  return Math.min(MAX_INTERVAL, Math.max(1, Math.round(i)));
}

const daysBetween = (a: string, b: string) => Math.round((Date.parse(b + 'T12:00:00') - Date.parse(a + 'T12:00:00')) / 86_400_000);
const addDays = (s: string, n: number) => {
  const d = new Date(s + 'T12:00:00');
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/**
 * Aplica uma revisão. "Errei" deixa o cartão para hoje (volta na mesma sessão);
 * as demais notas agendam em dias.
 */
export function review(prev: CardState | undefined, g: Rating, today: string): CardState {
  if (!prev) {
    const s = W[g - 1];
    const d = d0(g);
    return { s, d, reps: 1, lapses: g === 1 ? 1 : 0, last: today, first: today, due: g === 1 ? today : addDays(today, intervalFor(s)) };
  }
  const t = Math.max(0, daysBetween(prev.last, today));
  const r = retrievability(t, prev.s);
  const dNew = clampD(W[7] * d0(4) + (1 - W[7]) * (prev.d - W[6] * (g - 3)));
  let s: number;
  if (g === 1) {
    s = W[11] * prev.d ** -W[12] * ((prev.s + 1) ** W[13] - 1) * Math.exp(W[14] * (1 - r));
    s = Math.min(s, prev.s);
  } else {
    const hard = g === 2 ? W[15] : 1;
    const easy = g === 4 ? W[16] : 1;
    s = prev.s * (Math.exp(W[8]) * (11 - prev.d) * prev.s ** -W[9] * (Math.exp(W[10] * (1 - r)) - 1) * hard * easy + 1);
  }
  return {
    s,
    d: dNew,
    reps: prev.reps + 1,
    lapses: prev.lapses + (g === 1 ? 1 : 0),
    last: today,
    first: prev.first ?? prev.last,
    due: g === 1 ? today : addDays(today, intervalFor(s)),
  };
}

/** Prévia dos intervalos de cada botão ("hoje", "1 d", "3 d", "2 meses"…). */
export function preview(prev: CardState | undefined, today: string): Record<Rating, string> {
  const out = {} as Record<Rating, string>;
  for (const g of [1, 2, 3, 4] as Rating[]) {
    const n = review(prev, g, today);
    out[g] = humanInterval(daysBetween(today, n.due));
  }
  return out;
}

export function humanInterval(days: number): string {
  if (days <= 0) return 'hoje';
  if (days < 30) return `${days} d`;
  if (days < 365) return `${Math.round(days / 30)} ${Math.round(days / 30) === 1 ? 'mês' : 'meses'}`;
  const y = Math.round(days / 36.5) / 10;
  return `${String(y).replace('.', ',')} ${y === 1 ? 'ano' : 'anos'}`;
}
