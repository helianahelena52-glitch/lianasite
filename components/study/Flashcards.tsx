'use client';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DEFAULT_SCOPE, resolveScope, type Scope } from '@/lib/study-data';
import { actions, getState, today, useUser } from '@/lib/store';
import { preview, type Rating } from '@/src/study/fsrs';
import { clozeCard, frontBackCard, precedentCards, type Card, type CardType } from '@/src/study/generate';
import type { SiteCatalogEntry } from '@/src/site/types';
import ScopePicker from './ScopePicker';

const TYPES: [CardType, string][] = [['cloze', 'Lacuna (palavra-chave, prazo, número)'], ['fb', 'Frente e verso (dispositivo → texto)'], ['sum', 'Súmulas (número ↔ enunciado)']];
const RATE: [Rating, string][] = [[1, 'Errei'], [2, 'Difícil'], [3, 'Bom'], [4, 'Fácil']];

/** Aplica a edição do usuário a um cartão gerado. */
const withEdit = (c: Card, edits: Record<string, { front: string; back: string }>): Card => {
  const e = edits[c.id];
  return e ? { ...c, front: e.front, back: e.back, blank: undefined } : c;
};

function Marked({ text, blank }: { text: string; blank?: [number, number] }) {
  if (!blank) return <>{text}</>;
  return <>{text.slice(0, blank[0])}<mark className="rounded bg-accs px-0.5 font-semibold text-acc">{text.substr(blank[0], blank[1])}</mark>{text.slice(blank[0] + blank[1])}</>;
}

function Front({ c }: { c: Card }) {
  if (c.type !== 'cloze' || !c.front.includes('_____')) return <>{c.front}</>;
  const [a, b] = c.front.split('_____');
  return <>{a}<span className="inline-block min-w-[100px] border-b-2 border-acc align-baseline" aria-label="lacuna">&nbsp;</span>{b}</>;
}

function CardEditor({ card, onDone }: { card: Card; onDone: () => void }) {
  const [front, setFront] = useState(card.front);
  const [back, setBack] = useState(card.back);
  const custom = card.type === 'custom';
  return (
    <form className="mt-4 grid gap-2" onSubmit={(e) => {
      e.preventDefault();
      if (custom) actions.saveCustomCard({ ...getState().custom[card.id.slice(7)], front, back });
      else actions.editCard(card.id, front, back);
      onDone();
    }}>
      <label className="text-sm font-medium" htmlFor="ef">Frente</label>
      <textarea id="ef" className="field min-h-[80px]" value={front} onChange={(e) => setFront(e.target.value)} />
      <label className="text-sm font-medium" htmlFor="eb">Verso</label>
      <textarea id="eb" className="field min-h-[80px]" value={back} onChange={(e) => setBack(e.target.value)} />
      <div className="flex flex-wrap gap-2">
        <button className="btn btn-sm">Salvar cartão</button>
        {!custom && getState().cardEdits[card.id] && <button type="button" className="btn-alt btn-sm" onClick={() => { actions.resetCardEdit(card.id); onDone(); }}>Voltar ao texto original</button>}
        <button type="button" className="btn-alt btn-sm" onClick={onDone}>Cancelar</button>
      </div>
    </form>
  );
}

function Session({ queue: initial, onEnd }: { queue: Card[]; onEnd: () => void }) {
  const [queue, setQueue] = useState(initial);
  const [k, setK] = useState(0);
  const [shown, setShown] = useState(false);
  const [editing, setEditing] = useState(false);
  const again = useRef(new Set<string>());
  const cards = useUser((s) => s.cards);
  const edits = useUser((s) => s.cardEdits);
  const custom = useUser((s) => s.custom);
  // Cartão próprio: lê o texto atual (pode ter sido editado durante a sessão).
  const live = (x: Card): Card => {
    const cc = x.type === 'custom' ? custom[x.id.slice(7)] : undefined;
    return cc ? { ...x, front: cc.front, back: cc.back } : withEdit(x, edits);
  };
  const c = queue[k] ? live(queue[k]) : null;
  const pv = useMemo(() => (c ? preview(cards[c.id], today()) : null), [c, cards]);

  const rate = useCallback((g: Rating) => {
    if (!c) return;
    actions.rateCard(c.id, g);
    if (g === 1 && !again.current.has(c.id)) {
      again.current.add(c.id);
      setQueue((q) => [...q, q[k]]);
    }
    setShown(false);
    setEditing(false);
    setK((x) => x + 1);
  }, [c, k]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (editing || (e.target as HTMLElement).closest('input,textarea,select')) return;
      if (!shown && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); setShown(true); }
      else if (shown && ['1', '2', '3', '4'].includes(e.key)) rate(+e.key as Rating);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [shown, rate, editing]);

  if (!c)
    return (
      <div className="card" role="status">
        <h2 className="mt-0 text-xl font-semibold">Sessão concluída</h2>
        <p className="text-mut">{initial.length} {initial.length === 1 ? 'cartão revisado' : 'cartões revisados'}{again.current.size ? `; ${again.current.size} voltaram na mesma sessão` : ''}.</p>
        <button className="btn" onClick={onEnd}>Voltar</button>
      </div>
    );
  const href = c.unit ? `/lei/${c.law}/#${c.unit}` : null;
  return (
    <div>
      <p className="mb-2 text-sm text-mut" aria-live="polite">Cartão {Math.min(k + 1, queue.length)} de {queue.length}</p>
      <div className="rounded-[18px] border border-line bg-paper p-[clamp(18px,3vw,32px)] shadow-[0_8px_30px_rgba(0,0,0,.05)]">
        <p className="m-0 mb-2 text-[13px] font-semibold text-acc">{c.label}</p>
        {c.lead && <p className="m-0 mb-2 font-serif text-[15px] italic text-mut">{c.lead}</p>}
        <div className="font-serif text-[20px] leading-relaxed" data-testid="card-text">
          {shown ? (c.type === 'cloze' ? <Marked text={c.back} blank={c.blank} /> : c.back) : <Front c={c} />}
        </div>
        {shown && c.type !== 'cloze' && <p className="m-0 mt-3 border-t border-line pt-3 text-sm text-mut">Pergunta: {c.front}</p>}
        {!shown ? (
          <div className="mt-6 flex flex-wrap gap-2">
            <button className="btn" onClick={() => setShown(true)}>Mostrar resposta <kbd className="text-xs opacity-75">espaço</kbd></button>
          </div>
        ) : (
          <div className="mt-6 grid grid-cols-2 gap-2 sm:grid-cols-4" role="group" aria-label="Como foi?">
            {RATE.map(([g, l]) => (
              <button key={g} className={g === 3 ? 'btn justify-center' : 'btn-alt justify-center'} onClick={() => rate(g)}>
                <span>{l}</span><span className="text-xs font-normal opacity-80">{pv?.[g]}</span>
              </button>
            ))}
          </div>
        )}
        <div className="mt-4 flex flex-wrap gap-3 text-sm">
          <button className="font-semibold text-ref" onClick={() => setEditing((v) => !v)}>Editar cartão</button>
          <button className="font-semibold text-ref" onClick={() => { actions.toggleSuspend(c.id); setShown(false); setK((x) => x + 1); }}>Suspender</button>
          {href && <Link href={href} className="font-semibold">Ver na lei</Link>}
        </div>
        {editing && <CardEditor card={c} onDone={() => setEditing(false)} />}
      </div>
      <p className="mt-3 text-xs text-mut">Atalhos: espaço mostra a resposta; 1 errei, 2 difícil, 3 bom, 4 fácil.</p>
    </div>
  );
}

function MyCards({ catalog }: { catalog: SiteCatalogEntry[] }) {
  const custom = useUser((s) => s.custom);
  const [front, setFront] = useState('');
  const [back, setBack] = useState('');
  const [law, setLaw] = useState('');
  const list = Object.values(custom).sort((a, b) => b.created.localeCompare(a.created));
  return (
    <section aria-labelledby="mc" className="card">
      <h2 id="mc" className="mt-0 text-lg font-semibold">Meus cartões</h2>
      <form className="grid gap-2" onSubmit={(e) => {
        e.preventDefault();
        if (!front.trim() || !back.trim()) return;
        actions.saveCustomCard({ id: Date.now().toString(36), front: front.trim(), back: back.trim(), law: law || undefined });
        setFront(''); setBack('');
      }}>
        <label htmlFor="nf" className="text-sm font-medium">Frente (pergunta)</label>
        <textarea id="nf" className="field min-h-[70px]" value={front} onChange={(e) => setFront(e.target.value)} />
        <label htmlFor="nb" className="text-sm font-medium">Verso (resposta)</label>
        <textarea id="nb" className="field min-h-[70px]" value={back} onChange={(e) => setBack(e.target.value)} />
        <label htmlFor="nl" className="text-sm font-medium">Lei (opcional — o cartão entra nas sessões dessa lei)</label>
        <select id="nl" className="field" value={law} onChange={(e) => setLaw(e.target.value)}>
          <option value="">Nenhuma (aparece em qualquer sessão)</option>
          {catalog.map((l) => <option key={l.id} value={l.id}>{l.short}</option>)}
        </select>
        <div><button className="btn btn-sm">Criar cartão</button></div>
      </form>
      {list.length > 0 && (
        <ul className="m-0 mt-4 list-none p-0">
          {list.map((c) => (
            <li key={c.id} className="flex items-start justify-between gap-3 border-t border-line py-2 text-sm">
              <span><b>{c.front}</b><br /><span className="text-mut">{c.back}</span></span>
              <button className="btn-alt btn-sm flex-none" onClick={() => actions.deleteCustomCard(c.id)}>Excluir</button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default function Flashcards({ catalog }: { catalog: SiteCatalogEntry[] }) {
  const [scope, setScope] = useState<Scope>(DEFAULT_SCOPE);
  const [types, setTypes] = useState<CardType[]>(['cloze', 'fb', 'sum']);
  const [newLimit, setNewLimit] = useState(20);
  const [deck, setDeck] = useState<Card[] | null>(null);
  const [queue, setQueue] = useState<Card[] | null>(null);
  const [loading, setLoading] = useState(false);
  const st = useUser((s) => s);

  // Monta o baralho do escopo sempre que ele muda.
  useEffect(() => {
    let alive = true;
    setLoading(true);
    resolveScope(scope, getState()).then((d) => {
      if (!alive) return;
      const cards: Card[] = [];
      for (const u of d.units) {
        if (types.includes('cloze')) { const c = clozeCard(u); if (c) cards.push(c); }
        if (types.includes('fb')) { const c = frontBackCard(u); if (c) cards.push(c); }
      }
      if (types.includes('sum')) for (const p of d.precs) cards.push(...precedentCards(p));
      setDeck(cards);
      setLoading(false);
    }).catch(() => alive && setLoading(false));
    return () => { alive = false; };
  }, [scope, types, st.read, st.fav, st.errs]);

  const todayStr = today();
  const customCards: Card[] = Object.values(st.custom)
    .filter((c) => !c.law || c.law === scope.law)
    .map((c) => ({ id: `custom:${c.id}`, type: 'custom', law: c.law ?? '', label: 'Meu cartão', front: c.front, back: c.back }));
  const all = [...(deck ?? []), ...customCards].filter((c) => !st.suspended[c.id]);
  const due = all.filter((c) => st.cards[c.id] && st.cards[c.id].due <= todayStr).sort((a, b) => st.cards[a.id].due.localeCompare(st.cards[b.id].due));
  const fresh = all.filter((c) => !st.cards[c.id]);
  const learnedToday = Object.values(st.cards).filter((c) => (c.first ?? (c.reps === 1 ? c.last : '')) === todayStr).length;
  const newToday = Math.max(0, newLimit - learnedToday);

  if (queue) return <Session queue={queue} onEnd={() => setQueue(null)} />;
  return (
    <div className="flex flex-col gap-6">
      <section className="card grid gap-4">
        <ScopePicker catalog={catalog} value={scope} onChange={setScope} idPrefix="fc" />
        <fieldset className="m-0 border-0 p-0">
          <legend className="mb-1 text-sm font-medium">Tipos de cartão</legend>
          <div className="flex flex-wrap gap-x-5">
            {TYPES.map(([t, l]) => (
              <label key={t} className="flex min-h-tap items-center gap-2 text-sm">
                <input type="checkbox" className="h-5 w-5" checked={types.includes(t)} onChange={(e) => setTypes(e.target.checked ? [...types, t] : types.filter((x) => x !== t))} />
                {l}
              </label>
            ))}
          </div>
        </fieldset>
        <label className="flex flex-wrap items-center gap-2 text-sm font-medium">
          Cartões novos por dia
          <input type="number" min={0} max={200} className="field !min-h-[36px] !w-20 !py-1" value={newLimit} onChange={(e) => setNewLimit(Math.max(0, +e.target.value || 0))} />
        </label>
        <div className="flex flex-wrap items-center gap-3" aria-live="polite">
          {loading ? <span className="text-mut">Montando o baralho…</span> : (
            <>
              <span className="text-sm"><b>{due.length}</b> para revisar · <b>{Math.min(fresh.length, newToday)}</b> novos hoje · {all.length} no baralho</span>
              <button
                className="btn"
                disabled={!due.length && !Math.min(fresh.length, newToday)}
                onClick={() => setQueue([...due, ...fresh.slice(0, newToday)].slice(0, 200))}
              >
                Começar
              </button>
            </>
          )}
        </div>
        {!loading && !all.length && <p className="m-0 text-sm text-mut">Nada neste filtro. Marque artigos como lidos, favorite alguns ou desmarque os filtros.</p>}
      </section>
      <MyCards catalog={catalog} />
    </div>
  );
}
