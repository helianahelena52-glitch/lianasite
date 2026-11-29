'use client';
import { useState } from 'react';
import { DEFAULT_SCOPE, resolveScope, type Scope } from '@/lib/study-data';
import { getState } from '@/lib/store';
import { rng, shuffle } from '@/src/study/cloze';
import { generateQuestions, type QType, type Question } from '@/src/study/generate';
import type { SiteCatalogEntry } from '@/src/site/types';
import dynamic from 'next/dynamic';

// O SDK da Anthropic só é baixado quando a aba "Discursiva (IA)" é aberta.
const Discursive = dynamic(() => import('./Discursive'), { ssr: false, loading: () => <p className="text-mut">Carregando…</p> });
import MyQuestions, { toQuestion } from './MyQuestions';
import { Exam, Practice } from './QuestionRunner';
import ScopePicker from './ScopePicker';
import { ErrorBook, Stats } from './Stats';

type Tab = 'praticar' | 'simulado' | 'minhas' | 'stats' | 'erros' | 'discursiva';
const TABS: [Tab, string][] = [['praticar', 'Praticar'], ['simulado', 'Simulado'], ['minhas', 'Minhas questões'], ['stats', 'Estatísticas'], ['erros', 'Caderno de erros'], ['discursiva', 'Discursiva (IA)']];
const QTYPES: [QType | 'my', string][] = [['ce', 'Certo ou errado (estilo Cebraspe)'], ['mc', 'Complete a lacuna'], ['dp', 'Qual é o dispositivo?'], ['sum', 'Qual súmula?'], ['link', 'Súmula ↔ dispositivo'], ['my', 'Minhas questões']];

export default function Questions({ catalog }: { catalog: SiteCatalogEntry[] }) {
  const [tab, setTab] = useState<Tab>('praticar');
  const [scope, setScope] = useState<Scope>(DEFAULT_SCOPE);
  const [types, setTypes] = useState<(QType | 'my')[]>(['ce', 'mc', 'dp', 'sum', 'link', 'my']);
  const [n, setN] = useState(10);
  const [minutes, setMinutes] = useState(20);
  const [run, setRun] = useState<{ qs: Question[]; mode: 'praticar' | 'simulado' } | null>(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const start = async (mode: 'praticar' | 'simulado', sc = scope) => {
    setBusy(true);
    setMsg('');
    try {
      const st = getState();
      const d = await resolveScope(sc, st);
      const rnd = rng(Date.now() & 0x7fffffff);
      const auto = types.filter((t): t is QType => t !== 'my');
      let qs = generateQuestions(d.units.length || sc.law === 'juris' ? d.units : [], d.precs, d.index, { types: auto, n, rnd });
      if (types.includes('my')) {
        const mine = Object.values(st.myQuestions)
          .filter((q) => (sc.law === 'juris' ? false : !q.law || q.law === sc.law) && (!sc.onlyErr || st.errs[`my:${q.id}`] || (q.unit && st.errs[q.unit])))
          .map(toQuestion);
        qs = shuffle([...shuffle(mine, rnd).slice(0, Math.ceil(n / 3)), ...qs], rnd).slice(0, n);
      }
      if (!qs.length) setMsg('Não há conteúdo suficiente neste filtro para gerar questões. Tente desmarcar filtros ou escolher outros tipos.');
      else setRun({ qs, mode });
    } finally {
      setBusy(false);
    }
  };

  if (run) return run.mode === 'praticar' ? <Practice questions={run.qs} onEnd={() => setRun(null)} /> : <Exam questions={run.qs} minutes={minutes} onEnd={() => setRun(null)} />;

  const setup = (mode: 'praticar' | 'simulado') => (
    <form className="card grid gap-4" onSubmit={(e) => { e.preventDefault(); start(mode); }}>
      <ScopePicker catalog={catalog} value={scope} onChange={setScope} idPrefix={mode} />
      <fieldset className="m-0 border-0 p-0">
        <legend className="mb-1 text-sm font-medium">Tipos de questão</legend>
        <div className="grid gap-x-5 sm:grid-cols-2">
          {QTYPES.map(([t, l]) => (
            <label key={t} className="flex min-h-tap items-center gap-2 text-sm">
              <input type="checkbox" className="h-5 w-5" checked={types.includes(t)} onChange={(e) => setTypes(e.target.checked ? [...types, t] : types.filter((x) => x !== t))} />
              {l}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="flex flex-wrap items-end gap-4">
        <label className="text-sm font-medium">
          Quantidade
          <select className="field mt-1 !w-28" value={n} onChange={(e) => setN(+e.target.value)}>
            {[5, 10, 20, 30, 50, 80].map((x) => <option key={x}>{x}</option>)}
          </select>
        </label>
        {mode === 'simulado' && (
          <label className="text-sm font-medium">
            Tempo (minutos)
            <input type="number" min={1} max={300} className="field mt-1 !w-28" value={minutes} onChange={(e) => setMinutes(Math.max(1, +e.target.value || 1))} />
          </label>
        )}
        <button className="btn" disabled={busy || !types.length}>{busy ? 'Gerando…' : mode === 'praticar' ? 'Gerar questões' : 'Começar simulado'}</button>
      </div>
      {msg && <p role="alert" className="m-0 text-sm text-acc">{msg}</p>}
      <p className="m-0 text-xs text-mut">
        {mode === 'praticar' ? 'A correção aparece logo depois de cada resposta, com o texto da lei e o trecho em destaque.' : 'As respostas só são corrigidas no fim (ou quando o tempo acabar). O resultado entra nas estatísticas.'}
      </p>
    </form>
  );

  return (
    <div>
      <div role="tablist" aria-label="Questões" className="mb-5 flex flex-wrap gap-1 border-b border-line">
        {TABS.map(([t, l]) => (
          <button key={t} role="tab" id={`tab-${t}`} aria-selected={tab === t} aria-controls={`panel-${t}`} onClick={() => setTab(t)}
            className={`-mb-px min-h-tap border-b-2 px-3 text-sm font-semibold ${tab === t ? 'border-acc text-ink' : 'border-transparent text-mut hover:text-ink'}`}>
            {l}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
        {tab === 'praticar' && setup('praticar')}
        {tab === 'simulado' && setup('simulado')}
        {tab === 'minhas' && <MyQuestions catalog={catalog} />}
        {tab === 'stats' && <Stats catalog={catalog} />}
        {tab === 'erros' && <ErrorBook catalog={catalog} onRetry={(law) => { const sc = { ...DEFAULT_SCOPE, law, onlyErr: true }; setScope(sc); setTab('praticar'); start('praticar', sc); }} />}
        {tab === 'discursiva' && <Discursive catalog={catalog} />}
      </div>
    </div>
  );
}
