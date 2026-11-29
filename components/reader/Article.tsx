'use client';
import { memo, useState } from 'react';
import { actions, useUser } from '@/lib/store';
import type { SiteArticle, SitePrecedent, SiteTarget } from '@/src/site/types';
import RefText from './RefText';
import { PrecedentCard, TargetCard, targetHref } from './TargetCard';

function NoteEditor({ art, onDone }: { art: SiteArticle; onDone: () => void }) {
  const notes = useUser((s) => s.notes);
  const [unit, setUnit] = useState(art.units[0].id);
  const [text, setText] = useState(notes[art.units[0].id] ?? '');
  return (
    <div className="mt-2 rounded-[12px] border border-line bg-paper p-3 font-sans">
      <label className="mb-1 block text-sm font-medium" htmlFor={`nu-${art.id}`}>Dispositivo</label>
      <select
        id={`nu-${art.id}`}
        className="field mb-2"
        value={unit}
        onChange={(e) => {
          setUnit(e.target.value);
          setText(notes[e.target.value] ?? '');
        }}
      >
        {art.units.map((u) => (
          <option key={u.id} value={u.id}>{u.kind === 'art' ? `${art.label} (caput)` : `${art.label}, ${u.label}`}</option>
        ))}
      </select>
      <label className="mb-1 block text-sm font-medium" htmlFor={`nt-${art.id}`}>Anotação</label>
      <textarea id={`nt-${art.id}`} className="field min-h-[90px]" value={text} onChange={(e) => setText(e.target.value)} autoFocus />
      <div className="mt-2 flex gap-2">
        <button className="btn btn-sm" onClick={() => { actions.setNote(unit, text); onDone(); }}>Salvar</button>
        <button className="btn-alt btn-sm" onClick={onDone}>Cancelar</button>
      </div>
    </div>
  );
}

function Article({ art, law, targets, prec, onHistory, onGo }: {
  art: SiteArticle;
  law: string;
  targets: Record<string, SiteTarget>;
  prec: Record<string, SitePrecedent>;
  onHistory: (art: SiteArticle) => void;
  onGo: (t: SiteTarget) => void;
}) {
  const read = useUser((s) => !!s.read[art.id]);
  const fav = useUser((s) => !!s.fav[art.id]);
  const hot = useUser((s) => !!s.hot[art.id]);
  const notes = useUser((s) => s.notes);
  const hl = useUser((s) => s.hl);
  const [editing, setEditing] = useState(false);

  // Margem: dispositivos citados (sem repetir, na ordem) e jurisprudência.
  const seen = new Set<string>();
  const side: SiteTarget[] = [];
  for (const u of art.units) for (const r of u.refs ?? []) for (const k of r.t) if (!seen.has(k) && targets[k]) { seen.add(k); side.push(targets[k]); }
  const precs = (art.prec ?? []).map((p) => prec[p]).filter(Boolean);

  return (
    <article
      id={`art-${art.key}`}
      data-art={art.key}
      className={`art grid grid-cols-1 gap-2.5 border-b border-dashed border-line py-4 min-[820px]:grid-cols-[minmax(0,1fr)_300px] min-[820px]:gap-6 xl:grid-cols-[minmax(0,1fr)_330px] ${read ? 'read' : ''} ${art.revoked ? 'revoked' : ''}`}
    >
      <div className="reader-text min-w-0">
        {art.units.map((u, i) => (
          <div key={u.id}>
            <p id={u.id} data-u={u.id} className={`u d${u.depth}`}>
              {i === 0 ? (
                <span className="alabel">{art.label}{hot && <span title="Mais cobrado" className="ml-1">🔥</span>}{fav && <span title="Favorito" className="ml-0.5">★</span>}</span>
              ) : (
                <span className="lbl">{u.label}{u.kind === 'inc' ? ' –' : ''}</span>
              )}{' '}
              {art.orphan && i === 0 ? (
                <span className="nt">(caput tachado na fonte oficial — <a href={`#fonte`}>confira no Planalto</a>)</span>
              ) : (
                <span data-text={u.id}>
                  <RefText text={u.text} refs={u.refs} hls={hl[u.id] ?? []} targets={targets} lawHref={targetHref} />
                </span>
              )}
              {u.notes?.map((n, j) => (
                <span key={j} className="nt"> {n}</span>
              ))}
            </p>
            {notes[u.id] && (
              <div className="mb-2 whitespace-pre-wrap rounded-[10px] bg-warns px-3 py-2 font-sans text-sm">
                <span className="sr-only">Anotação: </span>{notes[u.id]}
              </div>
            )}
          </div>
        ))}
        {art.quote && (
          <details className="mb-2 font-sans text-sm text-mut">
            <summary className="cursor-pointer">Texto citado (redação dada a outra lei)</summary>
            <blockquote className="mt-1 border-l-2 border-line pl-3 font-serif">{art.quote.map((q, i) => <p key={i} className="m-0">{q}</p>)}</blockquote>
          </details>
        )}
        <div className="tools mt-2 flex flex-wrap gap-2 font-sans">
          <button className="chip" aria-pressed={read} onClick={() => actions.setRead([art.id], !read)}>{read ? '✓ Lido' : 'Marcar como lido'}</button>
          <button className="chip" aria-pressed={fav} onClick={() => actions.toggleFav(art.id)} aria-label={fav ? 'Remover dos favoritos' : 'Favoritar'}>{fav ? '★ Favorito' : '☆ Favoritar'}</button>
          <button className="chip" aria-pressed={hot} onClick={() => actions.toggleHot(art.id)}>{hot ? '🔥 Mais cobrado' : 'Mais cobrado?'}</button>
          <button className="chip" onClick={() => setEditing((v) => !v)}>Anotar</button>
          {art.hist && <button className="chip" onClick={() => onHistory(art)}>Histórico</button>}
        </div>
        {editing && <NoteEditor art={art} onDone={() => setEditing(false)} />}
      </div>
      {(side.length > 0 || precs.length > 0) && (
        <aside className="margin-col flex flex-col gap-2.5" aria-label={`Dispositivos citados no ${art.label}`}>
          {side.map((t, i) => <TargetCard key={i} t={t} onGo={onGo} />)}
          {precs.map((p) => <PrecedentCard key={p.id} p={p} />)}
        </aside>
      )}
    </article>
  );
}

export default memo(Article);
