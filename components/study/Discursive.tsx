'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ClaudeError, correctDiscursive, generateDiscursive, getApiKey, MODEL, parseGrade, setApiKey } from '@/lib/claude';
import { actions, getState } from '@/lib/store';
import { DEFAULT_SCOPE, resolveScope, type Scope } from '@/lib/study-data';
import { studyable, type StudyUnit } from '@/src/study/generate';
import type { SiteCatalogEntry } from '@/src/site/types';
import ScopePicker from './ScopePicker';

/** Questão discursiva gerada e corrigida pelo Claude, sempre mostrando o texto legal. */
export default function Discursive({ catalog }: { catalog: SiteCatalogEntry[] }) {
  const [key, setKey] = useState('');
  const [keyInput, setKeyInput] = useState('');
  const [scope, setScope] = useState<Scope>(DEFAULT_SCOPE);
  const [unit, setUnit] = useState<StudyUnit | null>(null);
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [feedback, setFeedback] = useState('');
  const [busy, setBusy] = useState<'' | 'gen' | 'fix'>('');
  const [err, setErr] = useState('');

  useEffect(() => setKey(getApiKey()), []);

  const pick = async () => {
    setErr('');
    const d = await resolveScope(scope, getState());
    // Dispositivos com conteúdo (de preferência os que não terminam em ":", que são só cabeça de lista).
    const pool = d.units.filter((u) => studyable(u.text) && !/:\s*$/.test(u.text));
    if (!pool.length) return setErr('Nada neste filtro. Escolha outra lei ou desmarque filtros.');
    setUnit(pool[Math.floor(Math.random() * pool.length)]);
    setQuestion(''); setAnswer(''); setFeedback('');
  };

  const run = async (what: 'gen' | 'fix') => {
    if (!unit) return;
    setBusy(what);
    setErr('');
    try {
      if (what === 'gen') {
        setQuestion(await generateDiscursive(key, unit.cite, unit.text, unit.lead));
        setAnswer(''); setFeedback('');
      } else {
        const fb = await correctDiscursive(key, unit.cite, unit.text, question, answer, unit.lead);
        setFeedback(fb);
        const g = parseGrade(fb);
        if (g != null) actions.answer({ key: `disc:${unit.id}`, type: 'disc', law: unit.law, unit: unit.id, ok: g >= 6 });
      }
    } catch (e) {
      setErr(e instanceof ClaudeError ? e.message : 'Algo deu errado. Tente de novo.');
    } finally {
      setBusy('');
    }
  };

  if (!key)
    return (
      <form className="card grid max-w-2xl gap-3" onSubmit={(e) => { e.preventDefault(); setApiKey(keyInput.trim()); setKey(keyInput.trim()); }}>
        <h2 className="m-0 text-lg font-semibold">Questões discursivas com o Claude (opcional)</h2>
        <p className="m-0 text-sm text-mut">
          O Claude ({MODEL}) escreve uma questão discursiva sobre um dispositivo e corrige a sua resposta com base no texto legal.
          Para usar, informe a sua chave da API da Anthropic (crie em console.anthropic.com). O uso é cobrado na sua conta.
        </p>
        <p className="m-0 rounded-[10px] bg-warns p-3 text-sm">
          A chave fica salva só neste navegador e é enviada direto para a Anthropic; ela não entra no backup. Não use em computador compartilhado.
        </p>
        <label htmlFor="ak" className="text-sm font-medium">Chave da API</label>
        <input id="ak" type="password" autoComplete="off" className="field" value={keyInput} onChange={(e) => setKeyInput(e.target.value)} placeholder="sk-ant-…" />
        <div><button className="btn" disabled={!keyInput.trim()}>Salvar chave</button></div>
      </form>
    );

  return (
    <div className="grid gap-5">
      <section className="card grid gap-3">
        <ScopePicker catalog={catalog} value={scope} onChange={setScope} idPrefix="disc" />
        <div className="flex flex-wrap gap-2">
          <button className="btn" onClick={pick}>{unit ? 'Sortear outro dispositivo' : 'Sortear dispositivo'}</button>
          <button className="btn-alt btn-sm" onClick={() => { setApiKey(''); setKey(''); }}>Remover minha chave</button>
        </div>
      </section>

      {unit && (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <section className="tg !p-4" aria-labelledby="tl">
            <b id="tl" className="t">Texto legal — {unit.cite}</b>
            {unit.lead && <p className="ld">{unit.lead}</p>}
            <p className="m-0 font-serif text-[16px]">{unit.text}</p>
            <Link href={`/lei/${unit.law}/#${unit.id}`} className="mt-2 inline-block text-sm font-semibold">Abrir na lei</Link>
          </section>
          <section className="grid gap-3">
            {!question ? (
              <button className="btn justify-self-start" disabled={!!busy} onClick={() => run('gen')}>{busy === 'gen' ? 'Gerando a questão…' : 'Gerar questão discursiva'}</button>
            ) : (
              <>
                <div className="card">
                  <p className="m-0 mb-1 text-xs font-semibold uppercase text-mut">Questão</p>
                  <p className="m-0 whitespace-pre-wrap font-serif text-[17px]" data-testid="disc-q">{question}</p>
                </div>
                <label htmlFor="da" className="text-sm font-medium">Sua resposta</label>
                <textarea id="da" className="field min-h-[180px]" value={answer} onChange={(e) => setAnswer(e.target.value)} />
                <div className="flex flex-wrap gap-2">
                  <button className="btn" disabled={!answer.trim() || !!busy} onClick={() => run('fix')}>{busy === 'fix' ? 'Corrigindo…' : 'Corrigir minha resposta'}</button>
                  <button className="btn-alt" disabled={!!busy} onClick={() => run('gen')}>Outra questão</button>
                </div>
              </>
            )}
            {feedback && (
              <div className="card" role="status">
                <p className="m-0 mb-1 text-xs font-semibold uppercase text-mut">Correção</p>
                <div className="whitespace-pre-wrap text-[15px]">{feedback}</div>
              </div>
            )}
          </section>
        </div>
      )}
      {err && <p role="alert" className="m-0 text-sm text-acc">{err}</p>}
      <p className="m-0 text-xs text-mut">Gerado por IA: confira sempre no texto legal ao lado. A correção usa só o dispositivo mostrado.</p>
    </div>
  );
}
