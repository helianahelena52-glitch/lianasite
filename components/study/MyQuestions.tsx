'use client';
import { useState } from 'react';
import { actions, today, useUser, type MyQuestion } from '@/lib/store';
import type { Question } from '@/src/study/generate';
import type { SiteCatalogEntry } from '@/src/site/types';

const LETTERS = 'ABCDE';
const lastFilled = (a: string[]) => a.reduce((k, o, i) => (o.trim() ? i : k), -1);

export function toQuestion(m: MyQuestion): Question {
  return {
    key: `my:${m.id}`, type: m.kind === 'ce' ? 'ce' : 'mc', law: m.law ?? '', unit: m.unit,
    label: [m.banca, m.ano, m.cargo].filter(Boolean).join(' · ') || 'Questão cadastrada',
    stem: m.stem, options: m.kind === 'ce' ? ['Certo', 'Errado'] : m.options, answer: m.answer,
    explain: { text: m.comment ?? '', note: `Gabarito: ${m.kind === 'ce' ? (m.answer === 0 ? 'Certo' : 'Errado') : LETTERS[m.answer]}.` },
    source: 'user', banca: m.banca, ano: m.ano, cargo: m.cargo,
  };
}

const EMPTY = { banca: '', ano: '', cargo: '', law: '', unit: '', stem: '', kind: 'ce' as 'ce' | 'mc', options: ['', '', '', '', ''], answer: 0, comment: '' };

/** Banco de questões próprias (banca, ano, cargo; certo/errado ou múltipla escolha). */
export default function MyQuestions({ catalog }: { catalog: SiteCatalogEntry[] }) {
  const mine = useUser((s) => s.myQuestions);
  const [f, setF] = useState(EMPTY);
  const [editId, setEditId] = useState<string | null>(null);
  const [err, setErr] = useState('');
  const set = (p: Partial<typeof EMPTY>) => setF((x) => ({ ...x, ...p }));
  const list = Object.values(mine).sort((a, b) => b.created.localeCompare(a.created));
  const save = () => {
    const opts = f.options.map((o) => o.trim()).filter(Boolean);
    if (!f.stem.trim()) return setErr('Escreva o enunciado.');
    if (f.kind === 'mc' && opts.length < 2) return setErr('Informe pelo menos duas alternativas.');
    if (f.kind === 'mc' && !f.options[f.answer]?.trim()) return setErr('O gabarito precisa ser uma alternativa preenchida.');
    const id = editId ?? Date.now().toString(36);
    actions.saveMyQuestion({
      id, banca: f.banca.trim() || undefined, ano: f.ano ? +f.ano : undefined, cargo: f.cargo.trim() || undefined,
      law: f.law || undefined, unit: f.unit.trim() || undefined, stem: f.stem.trim(), kind: f.kind,
      options: f.kind === 'mc' ? f.options.slice(0, lastFilled(f.options) + 1).map((o) => o.trim()) : [],
      answer: f.answer, comment: f.comment.trim() || undefined, created: mine[id]?.created ?? today(),
    });
    setF(EMPTY); setEditId(null); setErr('');
  };
  return (
    <div className="grid gap-6">
      <form className="card grid gap-3" onSubmit={(e) => { e.preventDefault(); save(); }} aria-labelledby="nq">
        <h2 id="nq" className="m-0 text-lg font-semibold">{editId ? 'Editar questão' : 'Cadastrar questão de concurso'}</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <div><label className="mb-1 block text-sm font-medium" htmlFor="qb">Banca</label><input id="qb" className="field" value={f.banca} onChange={(e) => set({ banca: e.target.value })} placeholder="Cebraspe" /></div>
          <div><label className="mb-1 block text-sm font-medium" htmlFor="qa">Ano</label><input id="qa" className="field" inputMode="numeric" value={f.ano} onChange={(e) => set({ ano: e.target.value.replace(/\D/g, '').slice(0, 4) })} placeholder="2024" /></div>
          <div><label className="mb-1 block text-sm font-medium" htmlFor="qc">Cargo</label><input id="qc" className="field" value={f.cargo} onChange={(e) => set({ cargo: e.target.value })} placeholder="Analista Judiciário" /></div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-sm font-medium" htmlFor="ql">Lei</label>
            <select id="ql" className="field" value={f.law} onChange={(e) => set({ law: e.target.value })}>
              <option value="">—</option>
              {catalog.map((l) => <option key={l.id} value={l.id}>{l.short}</option>)}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium" htmlFor="qu">Dispositivo (opcional, ex.: <code>cdc:art18:p1</code>)</label>
            <input id="qu" className="field" value={f.unit} onChange={(e) => set({ unit: e.target.value })} />
          </div>
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium" htmlFor="qs">Enunciado</label>
          <textarea id="qs" className="field min-h-[110px]" value={f.stem} onChange={(e) => set({ stem: e.target.value })} />
        </div>
        <fieldset className="m-0 border-0 p-0">
          <legend className="mb-1 text-sm font-medium">Tipo</legend>
          <label className="mr-5 inline-flex min-h-tap items-center gap-2"><input type="radio" name="kind" checked={f.kind === 'ce'} onChange={() => set({ kind: 'ce', answer: 0 })} /> Certo ou errado</label>
          <label className="inline-flex min-h-tap items-center gap-2"><input type="radio" name="kind" checked={f.kind === 'mc'} onChange={() => set({ kind: 'mc', answer: 0 })} /> Múltipla escolha</label>
        </fieldset>
        {f.kind === 'ce' ? (
          <fieldset className="m-0 border-0 p-0">
            <legend className="mb-1 text-sm font-medium">Gabarito</legend>
            <label className="mr-5 inline-flex min-h-tap items-center gap-2"><input type="radio" name="ce" checked={f.answer === 0} onChange={() => set({ answer: 0 })} /> Certo</label>
            <label className="inline-flex min-h-tap items-center gap-2"><input type="radio" name="ce" checked={f.answer === 1} onChange={() => set({ answer: 1 })} /> Errado</label>
          </fieldset>
        ) : (
          <fieldset className="m-0 grid gap-2 border-0 p-0">
            <legend className="mb-1 text-sm font-medium">Alternativas (marque o gabarito)</legend>
            {f.options.map((o, i) => (
              <div key={i} className="flex items-center gap-2">
                <input type="radio" name="gab" aria-label={`Gabarito ${LETTERS[i]}`} className="h-5 w-5" checked={f.answer === i} onChange={() => set({ answer: i })} />
                <b className="w-5">{LETTERS[i]})</b>
                <input className="field" aria-label={`Alternativa ${LETTERS[i]}`} value={o} onChange={(e) => set({ options: f.options.map((x, j) => (j === i ? e.target.value : x)) })} />
              </div>
            ))}
          </fieldset>
        )}
        <div>
          <label className="mb-1 block text-sm font-medium" htmlFor="qm">Comentário (opcional)</label>
          <textarea id="qm" className="field min-h-[70px]" value={f.comment} onChange={(e) => set({ comment: e.target.value })} />
        </div>
        {err && <p role="alert" className="m-0 text-sm text-acc">{err}</p>}
        <div className="flex gap-2">
          <button className="btn">{editId ? 'Salvar alterações' : 'Cadastrar'}</button>
          {editId && <button type="button" className="btn-alt" onClick={() => { setF(EMPTY); setEditId(null); }}>Cancelar</button>}
        </div>
      </form>
      <section aria-labelledby="lq">
        <h2 id="lq" className="mb-2 mt-0 text-lg font-semibold">Minhas questões ({list.length})</h2>
        {!list.length && <p className="text-mut">Nenhuma ainda. As questões cadastradas entram nas rodadas quando “Minhas questões” estiver marcado.</p>}
        <ul className="m-0 list-none p-0">
          {list.map((q) => (
            <li key={q.id} className="border-b border-line py-3">
              <p className="m-0 text-xs font-semibold uppercase text-mut">{[q.banca, q.ano, q.cargo].filter(Boolean).join(' · ') || 'Sem banca'} · {q.kind === 'ce' ? 'C/E' : 'múltipla escolha'}</p>
              <p className="m-0 mt-1 font-serif">{q.stem}</p>
              <div className="mt-1 flex gap-2">
                <button className="btn-alt btn-sm" onClick={() => {
                  setEditId(q.id);
                  setF({ banca: q.banca ?? '', ano: q.ano ? String(q.ano) : '', cargo: q.cargo ?? '', law: q.law ?? '', unit: q.unit ?? '', stem: q.stem, kind: q.kind,
                    options: [...q.options, '', '', '', '', ''].slice(0, 5), answer: q.answer, comment: q.comment ?? '' });
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}>Editar</button>
                <button className="btn-alt btn-sm" onClick={() => actions.deleteMyQuestion(q.id)}>Excluir</button>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
