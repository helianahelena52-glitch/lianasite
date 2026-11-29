'use client';
/** Painéis do leitor: sumário, busca na lei, histórico, ajustes de leitura e barra de grifo. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { wordDiff } from '@/src/core/history';
import { norm } from '@/src/core/text';
import type { SiteArticle, SiteHistoryChange, SiteLawIndex } from '@/src/site/types';
import { actions, useUser, type HlColor } from '@/lib/store';
import { loadChunk } from './chunks';

// ---------------- Sumário ----------------
export function Toc({ index, onPick, open, onClose }: { index: SiteLawIndex; onPick: (art: number) => void; open: boolean; onClose: () => void }) {
  const read = useUser((s) => s.read);
  const counts = useMemo(() => {
    const c = index.headings.map(() => 0);
    index.arts.forEach(([key, , , rev], i) => {
      if (rev) return;
      const id = `${index.id}:${key.startsWith('ADCT-') ? 'adct:art' + key.slice(5) : 'art' + key}`;
      if (read[id]) for (const h of index.paths[i]) c[h]++;
    });
    return c;
  }, [index, read]);
  const totals = useMemo(() => {
    const t = index.headings.map(() => 0);
    index.arts.forEach(([, , , rev], i) => { if (!rev) for (const h of index.paths[i]) t[h]++; });
    return t;
  }, [index]);
  return (
    <nav
      aria-label="Sumário"
      className={`chrome toc overflow-auto border-r border-line bg-paper px-3 py-4 ${open ? 'fixed inset-y-0 left-0 z-40 block w-[min(330px,88vw)] shadow-2xl' : 'hidden'} xl:sticky xl:top-0 xl:block xl:h-screen xl:w-auto xl:shadow-none`}
    >
      <div className="mb-2 flex items-center justify-between">
        <b className="text-sm">Sumário</b>
        <button className="min-h-[36px] min-w-[36px] rounded-full text-lg text-mut xl:hidden" onClick={onClose} aria-label="Fechar sumário">×</button>
      </div>
      {index.headings.length === 0 && <p className="text-sm text-mut">Esta lei não tem títulos ou capítulos.</p>}
      <ul className="m-0 list-none p-0">
        {index.headings.map((h, i) => (
          <li key={i}>
            <button
              onClick={() => { onPick(h.first); onClose(); }}
              className={`block w-full rounded-lg px-2 py-1.5 text-left text-[13.5px] leading-snug hover:bg-bg ${h.lv <= 2 ? 'font-bold' : ''}`}
              style={{ paddingLeft: 8 + Math.max(0, h.lv - 2) * 10 }}
            >
              {totals[i] > 0 && <span className="float-right ml-2 text-xs font-normal text-mut">{counts[i]}/{totals[i]}</span>}
              {h.text}
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}

// ---------------- Busca na lei ----------------
type Hit = { id: string; label: string; text: string; at: number; len: number };

/** Acentos ignorados; "aspas" = frase exata; demais palavras precisam todas aparecer. */
export function matcher(q: string): ((text: string) => { at: number; len: number } | null) | null {
  const phrases = [...q.matchAll(/"([^"]+)"/g)].map((m) => norm(m[1]).trim()).filter(Boolean);
  const words = norm(q.replace(/"[^"]*"/g, ' ')).split(/\s+/).filter((w) => w.length >= 2);
  const all = [...phrases, ...words];
  if (!all.length || all.join('').length < 3) return null;
  return (text: string) => {
    const n = norm(text);
    let first = -1, len = 0;
    for (const w of all) {
      const i = n.indexOf(w);
      if (i < 0) return null;
      if (first < 0 || i < first) { first = i; len = w.length; }
    }
    return { at: first, len };
  };
}

export function LawSearch({ index, onPick }: { index: SiteLawIndex; onPick: (unitId: string) => void }) {
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<Hit[] | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async () => {
    const m = matcher(q);
    if (!m) return setHits(null);
    setBusy(true);
    const chunks = await Promise.all(Array.from({ length: index.chunks }, (_, k) => loadChunk(index.id, k)));
    const out: Hit[] = [];
    for (const c of chunks) for (const it of c.items) {
      if ('h' in it) continue;
      for (const u of it.units) {
        const r = m(u.text);
        if (r) out.push({ id: u.id, label: u.kind === 'art' ? it.label : `${it.label}, ${u.label}`, text: u.text, ...r });
        if (out.length >= 300) break;
      }
    }
    setHits(out);
    setBusy(false);
  };
  return (
    <div className="font-sans">
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); run(); }} role="search">
        <label htmlFor="lawq" className="sr-only">Buscar nesta lei</label>
        <input id="lawq" className="field" type="search" placeholder='Buscar nesta lei (ex.: "trinta dias")' value={q} onChange={(e) => setQ(e.target.value)} />
        <button className="btn btn-sm" type="submit">Buscar</button>
      </form>
      {busy && <p className="text-sm text-mut">Buscando…</p>}
      {hits && !busy && (
        <div className="mt-2 max-h-[50vh] overflow-auto rounded-[12px] border border-line bg-paper p-2" aria-live="polite">
          <p className="m-0 px-1 text-xs text-mut">{hits.length}{hits.length >= 300 ? '+' : ''} resultado(s)</p>
          {hits.map((h) => (
            <button key={h.id} onClick={() => onPick(h.id)} className="block w-full rounded-lg px-2 py-2 text-left hover:bg-bg">
              <b className="text-[13px] text-acc">{h.label}</b>
              <span className="block font-serif text-[15px]">
                {h.at > 60 ? '…' + h.text.slice(h.at - 60, h.at) : h.text.slice(0, h.at)}
                <mark className="rounded bg-accs px-0.5 font-semibold text-acc">{h.text.slice(h.at, h.at + h.len)}</mark>
                {h.text.slice(h.at + h.len, h.at + h.len + 120)}{h.text.length > h.at + h.len + 120 ? '…' : ''}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------------- Histórico ----------------
export function HistoryDialog({ law, art, onClose }: { law: string; art: SiteArticle; onClose: () => void }) {
  const [items, setItems] = useState<SiteHistoryChange[] | null>(null);
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
    fetch(`/data/history/${law}.json`).then((r) => (r.ok ? r.json() : [])).then((all: SiteHistoryChange[]) =>
      setItems(all.filter((c) => c.unit === art.id || c.unit.startsWith(art.id + ':')).reverse()));
  }, [law, art.id]);
  const TYPE = { added: 'incluído', removed: 'removido', changed: 'alterado' };
  return (
    <dialog ref={ref} onClose={onClose} className="w-[min(720px,94vw)] rounded-[16px] border border-line bg-paper p-0 text-ink backdrop:bg-black/40">
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <b>Histórico de alterações — {art.label}</b>
        <button onClick={() => ref.current?.close()} className="min-h-tap min-w-tap text-xl text-mut" aria-label="Fechar">×</button>
      </div>
      <div className="max-h-[70vh] overflow-auto px-4 py-3">
        {!items && <p className="text-mut">Carregando…</p>}
        {items?.length === 0 && <p className="text-mut">Nenhuma alteração registrada desde que a lei entrou no acervo.</p>}
        {items?.map((c, i) => (
          <div key={i} className="mb-4">
            <p className="m-0 text-sm"><b>{c.label}</b> · {TYPE[c.type]} na coleta de {c.date.split('-').reverse().join('/')}</p>
            <p className="m-0 mt-1 font-serif">
              {wordDiff(c.before ?? '', c.after ?? '').map((p, j) =>
                p.t === '=' ? <span key={j}>{p.s}</span> : p.t === '-' ? <del key={j} className="bg-accs text-acc">{p.s}</del> : <ins key={j} className="bg-oks text-ok no-underline">{p.s}</ins>,
              )}
            </p>
          </div>
        ))}
      </div>
    </dialog>
  );
}

// ---------------- Ajustes de leitura ----------------
export function ReadingSettings() {
  const s = useUser((u) => u.settings);
  return (
    <div className="flex flex-wrap items-center gap-2 font-sans text-sm" role="group" aria-label="Ajustes de leitura">
      <button className="btn-alt btn-sm" onClick={() => actions.setSettings({ size: Math.max(14, s.size - 1) })} aria-label="Diminuir fonte">A−</button>
      <span className="tabular-nums text-mut" aria-live="polite">{s.size}px</span>
      <button className="btn-alt btn-sm" onClick={() => actions.setSettings({ size: Math.min(26, s.size + 1) })} aria-label="Aumentar fonte">A+</button>
      <label className="sr-only" htmlFor="theme">Tema</label>
      <select id="theme" className="field !min-h-[36px] !w-auto !py-0 text-sm" value={s.theme} onChange={(e) => actions.setSettings({ theme: e.target.value as 'auto' })}>
        <option value="auto">Tema do sistema</option>
        <option value="light">Claro</option>
        <option value="dark">Escuro</option>
      </select>
      <button className="chip" aria-pressed={s.focus} onClick={() => actions.setSettings({ focus: !s.focus })}>Modo foco</button>
    </div>
  );
}

// ---------------- Grifos ----------------
export interface HlMenu { unit: string; s: number; e: number; x: number; y: number; remove?: number }
const COLORS: [HlColor, string][] = [['yellow', 'Amarelo'], ['green', 'Verde'], ['blue', 'Azul'], ['pink', 'Rosa']];

export function HighlightMenu({ menu, onClose }: { menu: HlMenu; onClose: () => void }) {
  return (
    <div
      role="toolbar"
      aria-label="Grifar"
      className="fixed z-50 flex gap-1 rounded-full border border-line bg-paper p-1 shadow-lg"
      style={{ left: Math.max(8, Math.min(menu.x - 90, window.innerWidth - 200)), top: Math.max(8, menu.y - 52) }}
      onMouseDown={(e) => e.preventDefault()}
    >
      {menu.remove != null ? (
        <button className="chip" onClick={() => { actions.removeHighlight(menu.unit, menu.remove!); onClose(); }}>Remover grifo</button>
      ) : (
        COLORS.map(([c, name]) => (
          <button
            key={c}
            aria-label={`Grifar em ${name.toLowerCase()}`}
            className={`h-9 w-9 rounded-full border border-line hl-${c}`}
            style={{ background: `var(--hl-${c})` }}
            onClick={() => { actions.addHighlight(menu.unit, { s: menu.s, e: menu.e, c }); window.getSelection()?.removeAllRanges(); onClose(); }}
          />
        ))
      )}
    </div>
  );
}
