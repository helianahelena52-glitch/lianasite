/**
 * Cálculos do checklist (funções puras, testadas): leitura por dia, meta diária,
 * sequência de dias (streak) e leitura por semana.
 *
 * As datas são locais, no formato AAAA-MM-DD. Artigos marcados em lote ("marcar lei inteira")
 * contam no progresso, mas não na meta do dia nem na sequência — são leituras feitas antes.
 */

export const DAY_MS = 86_400_000;

export const toISO = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Data local a partir de AAAA-MM-DD (meio-dia, para não sofrer com horário de verão). */
export const fromISO = (s: string) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
};

export const addDays = (s: string, n: number) => {
  const d = fromISO(s);
  d.setDate(d.getDate() + n);
  return toISO(d);
};

/** Segunda-feira da semana de `s`. */
export const weekStart = (s: string) => {
  const d = fromISO(s);
  const dow = (d.getDay() + 6) % 7; // 0 = segunda
  return addDays(s, -dow);
};

/** Artigos lidos por dia (sem os marcados em lote). */
export function dailyCounts(read: Record<string, string>, bulk: Record<string, 1> = {}): Map<string, number> {
  const out = new Map<string, number>();
  for (const [id, day] of Object.entries(read)) {
    if (bulk[id]) continue;
    out.set(day, (out.get(day) ?? 0) + 1);
  }
  return out;
}

export interface StreakInfo {
  /** Dias seguidos batendo a meta, terminando hoje (ou ontem, se hoje ainda não bateu). */
  current: number;
  best: number;
  today: number;
  /** Hoje já bateu a meta. */
  doneToday: boolean;
  /** Quantos faltam hoje para bater a meta. */
  missing: number;
}

export function streak(counts: Map<string, number>, goal: number, today: string): StreakInfo {
  const g = Math.max(1, goal);
  const met = (d: string) => (counts.get(d) ?? 0) >= g;
  const t = counts.get(today) ?? 0;
  let current = 0;
  let d = met(today) ? today : addDays(today, -1);
  while (met(d)) {
    current++;
    d = addDays(d, -1);
  }
  // Recorde: maior sequência de dias consecutivos que bateram a meta.
  const days = [...counts.keys()].filter(met).sort();
  let best = 0, run = 0, prev = '';
  for (const day of days) {
    run = prev && addDays(prev, 1) === day ? run + 1 : 1;
    best = Math.max(best, run);
    prev = day;
  }
  return { current, best: Math.max(best, current), today: t, doneToday: t >= g, missing: Math.max(0, g - t) };
}

export interface Bucket { start: string; label: string; count: number }

const DOW = ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'];
const fmt = (s: string) => s.slice(8, 10) + '/' + s.slice(5, 7);

/** Os 7 dias (segunda a domingo) da semana de `today`. */
export function thisWeek(counts: Map<string, number>, today: string): Bucket[] {
  const mon = weekStart(today);
  return DOW.map((dow, i) => {
    const d = addDays(mon, i);
    return { start: d, label: `${dow} ${fmt(d)}`, count: counts.get(d) ?? 0 };
  });
}

/** Últimas `n` semanas (a atual por último). */
export function lastWeeks(counts: Map<string, number>, today: string, n = 12): Bucket[] {
  const cur = weekStart(today);
  const out: Bucket[] = [];
  for (let k = n - 1; k >= 0; k--) {
    const start = addDays(cur, -7 * k);
    let c = 0;
    for (let i = 0; i < 7; i++) c += counts.get(addDays(start, i)) ?? 0;
    out.push({ start, label: `sem. de ${fmt(start)}`, count: c });
  }
  return out;
}

/** Arredonda o topo do eixo para um número "limpo" (5, 10, 20, 25, 50…). */
export function niceMax(v: number): number {
  if (v <= 5) return 5;
  const p = 10 ** Math.floor(Math.log10(v));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= v) return m * p;
  return 10 * p;
}
