import { describe, expect, it } from 'vitest';
import { addDays, dailyCounts, lastWeeks, niceMax, streak, thisWeek, weekStart } from '../lib/progress';

/** Gera um mapa de leitura: { 'AAAA-MM-DD': n artigos }. */
const readMap = (days: Record<string, number>) => {
  const read: Record<string, string> = {};
  let k = 0;
  for (const [d, n] of Object.entries(days)) for (let i = 0; i < n; i++) read[`cdc:art${++k}`] = d;
  return read;
};

describe('datas', () => {
  it('soma dias atravessando mês e ano', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });
  it('semana começa na segunda', () => {
    expect(weekStart('2026-11-29')).toBe('2026-11-23'); // domingo → segunda anterior
    expect(weekStart('2026-11-23')).toBe('2026-11-23');
  });
});

describe('leitura por dia', () => {
  it('conta por dia e ignora marcações em lote', () => {
    const read = { 'cdc:art1': '2026-11-28', 'cdc:art2': '2026-11-28', 'cc:art1': '2026-11-29' };
    expect(Object.fromEntries(dailyCounts(read))).toEqual({ '2026-11-28': 2, '2026-11-29': 1 });
    expect(Object.fromEntries(dailyCounts(read, { 'cdc:art2': 1 }))).toEqual({ '2026-11-28': 1, '2026-11-29': 1 });
  });
});

describe('sequência de dias (streak)', () => {
  const T = '2026-11-29';
  it('conta dias seguidos que bateram a meta, terminando hoje', () => {
    const c = dailyCounts(readMap({ '2026-11-27': 10, '2026-11-28': 12, '2026-11-29': 10 }));
    expect(streak(c, 10, T)).toMatchObject({ current: 3, best: 3, today: 10, doneToday: true, missing: 0 });
  });
  it('hoje sem meta ainda não quebra a sequência de ontem', () => {
    const c = dailyCounts(readMap({ '2026-11-27': 10, '2026-11-28': 10, '2026-11-29': 4 }));
    expect(streak(c, 10, T)).toMatchObject({ current: 2, doneToday: false, missing: 6 });
  });
  it('um dia abaixo da meta quebra a sequência; o recorde fica', () => {
    const c = dailyCounts(readMap({ '2026-11-20': 5, '2026-11-21': 5, '2026-11-22': 5, '2026-11-23': 5, '2026-11-25': 5, '2026-11-26': 2, '2026-11-28': 5 }));
    expect(streak(c, 5, T)).toMatchObject({ current: 1, best: 4 });
  });
  it('sem leitura: zero', () => {
    expect(streak(new Map(), 10, T)).toMatchObject({ current: 0, best: 0, today: 0, missing: 10 });
  });
});

describe('semanas', () => {
  const c = dailyCounts(readMap({ '2026-11-23': 3, '2026-11-29': 2, '2026-11-16': 7, '2026-09-07': 1 }));
  it('esta semana, de segunda a domingo', () => {
    const w = thisWeek(c, '2026-11-29');
    expect(w.map((d) => d.count)).toEqual([3, 0, 0, 0, 0, 0, 2]);
    expect(w[0].label).toBe('seg 23/11');
  });
  it('últimas semanas, a atual por último', () => {
    const w = lastWeeks(c, '2026-11-29', 12);
    expect(w).toHaveLength(12);
    expect(w.at(-1)).toMatchObject({ start: '2026-11-23', count: 5 });
    expect(w.at(-2)).toMatchObject({ start: '2026-11-16', count: 7 });
    expect(w[0]).toMatchObject({ start: '2026-09-07', count: 1 });
  });
  it('eixo com topo "limpo"', () => {
    expect([3, 7, 12, 23, 40, 130].map(niceMax)).toEqual([5, 10, 20, 25, 50, 200]);
  });
});
