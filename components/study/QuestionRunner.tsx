'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { actions } from '@/lib/store';
import type { Question } from '@/src/study/generate';

const LETTERS = 'ABCDE';
const TYPE_LABEL: Record<string, string> = { ce: 'Certo ou errado', mc: 'Complete a lacuna', dp: 'Qual é o dispositivo?', sum: 'Qual súmula?', link: 'Súmula ↔ dispositivo' };

function Marked({ text, mark }: { text: string; mark?: [number, number] }) {
  if (!mark) return <>{text}</>;
  return <>{text.slice(0, mark[0])}<mark className="rounded bg-accs px-0.5 font-semibold text-acc">{text.substr(mark[0], mark[1])}</mark>{text.slice(mark[0] + mark[1])}</>;
}

function Stem({ q }: { q: Question }) {
  if (q.blank) {
    const [a, b] = q.stem.split('_____');
    return <>{a}<span className="inline-block min-w-[100px] border-b-2 border-acc">&nbsp;</span>{b}</>;
  }
  return <>{q.stem}</>;
}

function QuestionBody({ q, chosen, reveal, onPick }: { q: Question; chosen: number | null; reveal: boolean; onPick: (i: number) => void }) {
  return (
    <div className="rounded-[18px] border border-line bg-paper p-[clamp(18px,3vw,32px)]">
      <p className="m-0 mb-1 text-xs font-semibold uppercase tracking-wide text-mut">
        {q.source === 'user' ? `Minha questão${q.banca ? ` · ${q.banca}` : ''}${q.ano ? ` ${q.ano}` : ''}${q.cargo ? ` · ${q.cargo}` : ''}` : TYPE_LABEL[q.type]}
      </p>
      <p className="m-0 mb-2 text-[13px] font-semibold text-acc">{q.label}</p>
      {q.lead && <p className="m-0 mb-2 font-serif text-[15px] italic text-mut">{q.lead}</p>}
      <p className="m-0 font-serif text-[19px] leading-relaxed" data-testid="q-stem">{q.type === 'dp' || q.type === 'sum' || q.type === 'link' ? <>“<Stem q={q} />”</> : <Stem q={q} />}</p>
      <div className="mt-4 grid gap-2" role="radiogroup" aria-label="Alternativas">
        {q.options.map((o, i) => {
          const right = reveal && i === q.answer;
          const wrong = reveal && chosen === i && i !== q.answer;
          return (
            <button
              key={i}
              role="radio"
              aria-checked={chosen === i}
              disabled={reveal}
              onClick={() => onPick(i)}
              className={`min-h-[48px] rounded-[12px] border px-3.5 py-2.5 text-left text-base leading-snug ${right ? 'border-ok bg-oks' : wrong ? 'border-acc bg-accs' : chosen === i ? 'border-ref bg-refs' : 'border-line bg-paper hover:border-ref'}`}
            >
              {q.options.length > 2 && <b className="mr-1">{LETTERS[i]})</b>}{o}
              {right && <span className="sr-only"> (resposta correta)</span>}
            </button>
          );
        })}
      </div>
      {reveal && (
        <div className={`mt-4 rounded-[12px] p-3.5 text-[15px] ${chosen === q.answer ? 'bg-oks' : 'bg-accs'}`} role="status">
          <b>{chosen === q.answer ? 'Acertou.' : chosen == null ? 'Sem resposta.' : 'Errou.'}</b> {q.explain.note}
          {q.explain.text && <p className="m-0 mt-2 font-serif"><Marked text={q.explain.text} mark={q.explain.mark} /></p>}
          {q.unit && <Link href={`/lei/${q.unit.split(':')[0]}/#${q.unit}`} className="mt-2 inline-block text-sm font-semibold">Abrir na lei</Link>}
        </div>
      )}
    </div>
  );
}

const record = (q: Question, ok: boolean, ms: number, exam?: string) =>
  actions.answer({ key: q.key, type: q.source === 'user' ? 'my' : q.type, law: q.law, unit: q.unit, prec: q.prec, ok, ms, exam });

/** Prática: corrige na hora. */
export function Practice({ questions, onEnd }: { questions: Question[]; onEnd: () => void }) {
  const [k, setK] = useState(0);
  const [chosen, setChosen] = useState<number | null>(null);
  const [hits, setHits] = useState(0);
  const t0 = useRef(Date.now());
  const next = useRef<HTMLButtonElement>(null);
  const wrong = useRef<Question[]>([]);
  const q = questions[k];
  useEffect(() => { if (chosen != null) next.current?.focus(); }, [chosen]);
  if (!q)
    return (
      <div className="card" role="status">
        <h2 className="mt-0 text-xl font-semibold">Resultado: {hits} de {questions.length} ({Math.round((100 * hits) / questions.length)}%)</h2>
        {wrong.current.length > 0 && <p className="text-mut">As {wrong.current.length} que você errou foram para o caderno de erros.</p>}
        <button className="btn" onClick={onEnd}>Nova rodada</button>
      </div>
    );
  return (
    <div>
      <p className="mb-2 text-sm text-mut" aria-live="polite">Questão {k + 1} de {questions.length} · {hits} acerto(s)</p>
      <QuestionBody q={q} chosen={chosen} reveal={chosen != null} onPick={(i) => {
        setChosen(i);
        const ok = i === q.answer;
        if (ok) setHits((h) => h + 1);
        else wrong.current.push(q);
        record(q, ok, Date.now() - t0.current);
      }} />
      {chosen != null && (
        <div className="mt-3"><button ref={next} className="btn" onClick={() => { setK(k + 1); setChosen(null); t0.current = Date.now(); }}>{k + 1 < questions.length ? 'Próxima' : 'Ver resultado'}</button></div>
      )}
    </div>
  );
}

const mmss = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

/** Simulado cronometrado: responde tudo e corrige no fim (ou quando o tempo acaba). */
export function Exam({ questions, minutes, onEnd }: { questions: Question[]; minutes: number; onEnd: () => void }) {
  const [k, setK] = useState(0);
  const [ans, setAns] = useState<(number | null)[]>(() => questions.map(() => null));
  const [done, setDone] = useState(false);
  const [left, setLeft] = useState(minutes * 60);
  const examId = useRef(`sim-${Date.now().toString(36)}`);
  const started = useRef(Date.now());

  const finish = () => {
    if (done) return;
    setDone(true);
    const per = Math.round((Date.now() - started.current) / questions.length);
    questions.forEach((q, i) => record(q, ans[i] === q.answer, per, examId.current));
  };
  useEffect(() => {
    if (done) return;
    const t = setInterval(() => setLeft((s) => s - 1), 1000);
    return () => clearInterval(t);
  }, [done]);
  useEffect(() => { if (left <= 0) finish(); });  // tempo esgotado

  const hits = questions.filter((q, i) => ans[i] === q.answer).length;
  const q = questions[k];
  return (
    <div>
      <div className="sticky top-[56px] z-10 mb-3 flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-line bg-paper px-3 py-2 lg:top-2">
        <span className="text-sm">{done ? <b>Resultado: {hits} de {questions.length} ({Math.round((100 * hits) / questions.length)}%)</b> : <>Respondidas: {ans.filter((a) => a != null).length} de {questions.length}</>}</span>
        {!done && <span className={`font-mono text-lg tabular-nums ${left < 60 ? 'text-acc' : ''}`} role="timer" aria-label="Tempo restante">{mmss(Math.max(0, left))}</span>}
        {!done ? <button className="btn btn-sm" onClick={finish}>Entregar</button> : <button className="btn btn-sm" onClick={onEnd}>Novo simulado</button>}
      </div>
      <nav aria-label="Questões do simulado" className="mb-3 flex flex-wrap gap-1.5">
        {questions.map((qq, i) => {
          const st = done ? (ans[i] === qq.answer ? 'bg-oks border-ok' : 'bg-accs border-acc') : ans[i] != null ? 'bg-refs border-ref' : 'bg-paper border-line';
          return (
            <button key={i} onClick={() => setK(i)} aria-current={i === k ? 'step' : undefined} aria-label={`Questão ${i + 1}${ans[i] != null ? ', respondida' : ''}`}
              className={`h-10 w-10 rounded-lg border text-sm font-semibold ${st} ${i === k ? 'ring-2 ring-ref' : ''}`}>{i + 1}</button>
          );
        })}
      </nav>
      <QuestionBody q={q} chosen={ans[k]} reveal={done} onPick={(i) => setAns((a) => a.map((x, j) => (j === k ? i : x)))} />
      <div className="mt-3 flex gap-2">
        <button className="btn-alt" disabled={k === 0} onClick={() => setK(k - 1)}>Anterior</button>
        <button className="btn-alt" disabled={k === questions.length - 1} onClick={() => setK(k + 1)}>Próxima</button>
      </div>
    </div>
  );
}
