import { describe, expect, it } from 'vitest';
import { makeBackup, mergeStates, parseBackup, summarize } from '../lib/backup';
import type { UserState } from '../lib/store';
import { applyRecords, diffStates, toRecords } from '../src/sync/records';

const base = (): UserState => ({
  v: 1, read: {}, bulk: {}, notes: {}, fav: {}, hot: {}, hl: {}, settings: { size: 17, theme: 'auto', focus: false, goal: 10 },
  cards: {}, cardEdits: {}, custom: {}, suspended: {}, answers: [], errs: {}, myQuestions: {},
});

describe('registros de sincronização', () => {
  it('converte o estado em registros por item', () => {
    const s = { ...base(), read: { 'cdc:art18': '2026-11-29' }, notes: { 'cdc:art18': 'nota' }, answers: [{ key: 'ce:x', type: 'ce', law: 'cdc', ok: true, at: '2026-11-29T10:00:00Z' }] };
    const r = toRecords(s);
    expect([...r.values()].map((x) => `${x.kind}:${x.key}`).sort()).toEqual(['answer:2026-11-29T10:00:00Z|ce:x', 'note:cdc:art18', 'read:cdc:art18', 'settings:settings']);
  });

  it('diff: incluídos, alterados e apagados (respostas nunca são apagadas)', () => {
    const a = { ...base(), read: { 'cdc:art1': '2026-11-28', 'cdc:art2': '2026-11-28' }, notes: { 'cdc:art1': 'velha' } };
    const b = { ...base(), read: { 'cdc:art1': '2026-11-28', 'cdc:art3': '2026-11-29' }, notes: { 'cdc:art1': 'nova' } };
    const d = diffStates(a, b).map((r) => `${r.kind}:${r.key}=${JSON.stringify(r.value)}`).sort();
    expect(d).toEqual(['note:cdc:art1="nova"', 'read:cdc:art2=null', 'read:cdc:art3="2026-11-29"']);
  });

  it('aplicar o diff de outro aparelho reproduz o estado', () => {
    const a = { ...base(), read: { 'cdc:art1': '2026-11-28' }, hl: { 'cdc:art1': [{ s: 0, e: 5, c: 'yellow' as const }] } };
    const b = {
      ...a, read: { 'cdc:art1': '2026-11-28', 'cc:art2': '2026-11-29' }, hl: {}, fav: { 'cc:art2': 1 as const },
      cards: { 'cloze:cdc:art1': { due: '2026-12-03', s: 3.7, d: 5, reps: 1, lapses: 0, last: '2026-11-29', first: '2026-11-29' } },
      answers: [{ key: 'mc:y', type: 'mc', law: 'cc', ok: false, at: '2026-11-29T11:00:00Z' }], last: { law: 'cc', art: '2', label: 'Art. 2º' },
    };
    const applied = applyRecords(a, diffStates(a, b));
    expect(applied).toEqual(b);
    // O estado original não é alterado.
    expect(a.read).toEqual({ 'cdc:art1': '2026-11-28' });
  });
});

describe('backup', () => {
  it('lê o formato novo e o estado puro antigo; recusa outros arquivos', () => {
    const s = { ...base(), read: { 'cdc:art1': '2026-11-01' } };
    expect(parseBackup(JSON.stringify(makeBackup(s))).read).toEqual(s.read);
    expect(parseBackup(JSON.stringify(s)).read).toEqual(s.read);
    expect(() => parseBackup('{"foo":1}')).toThrow(/não é um backup/);
    expect(() => parseBackup('não é json')).toThrow(/JSON/);
  });

  it('juntar não perde nada e respeita as regras de cada tipo', () => {
    const cur = {
      ...base(), read: { 'cdc:art1': '2026-11-20', 'cdc:art2': '2026-11-25' }, notes: { 'cdc:art1': 'minha' },
      cards: { c1: { due: '2026-12-10', s: 9, d: 5, reps: 3, lapses: 0, last: '2026-11-28' } }, errs: { 'cdc:art9': 1 },
      answers: [{ key: 'a', type: 'ce', law: 'cdc', ok: true, at: '2026-11-28T10:00:00Z' }],
    };
    const inc = {
      ...base(), read: { 'cdc:art1': '2026-11-10', 'cc:art5': '2026-11-11' }, notes: { 'cdc:art1': 'do backup', 'cc:art5': 'outra' },
      cards: { c1: { due: '2026-12-01', s: 4, d: 5, reps: 2, lapses: 0, last: '2026-11-20' } }, errs: { 'cdc:art9': 3 },
      answers: [{ key: 'a', type: 'ce', law: 'cdc', ok: true, at: '2026-11-28T10:00:00Z' }, { key: 'b', type: 'mc', law: 'cc', ok: false, at: '2026-11-11T10:00:00Z' }],
      settings: { size: 22, theme: 'dark' as const, focus: true, goal: 30 },
    };
    const m = mergeStates(cur, inc);
    expect(m.read).toEqual({ 'cdc:art1': '2026-11-10', 'cdc:art2': '2026-11-25', 'cc:art5': '2026-11-11' });
    expect(m.notes).toEqual({ 'cdc:art1': 'minha', 'cc:art5': 'outra' });
    expect(m.cards.c1.last).toBe('2026-11-28');
    expect(m.errs['cdc:art9']).toBe(3);
    expect(m.answers.map((a) => a.key)).toEqual(['b', 'a']);
    expect(m.settings).toEqual(cur.settings);
    expect(summarize(m)).toMatchObject({ read: 3, notes: 2, cards: 1, answers: 2 });
  });
});
