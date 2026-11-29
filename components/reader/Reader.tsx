'use client';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { actions, useUser } from '@/lib/store';
import type { SiteArticle, SiteChunk, SiteLawIndex, SiteTarget } from '@/src/site/types';
import Article from './Article';
import { artKeyFromUnit, loadChunk, parseArtInput, primeChunk } from './chunks';
import { HighlightMenu, HistoryDialog, LawSearch, ReadingSettings, Toc, type HlMenu } from './Panels';
import Popup, { type PopupState } from './Popup';

const fmt = (iso?: string) => (iso ? iso.slice(0, 10).split('-').reverse().join('/') : '—');
const artId = (law: string, key: string) => `${law}:${key.startsWith('ADCT-') ? 'adct:art' + key.slice(5) : 'art' + key}`;

export default function Reader({ index, first }: { index: SiteLawIndex; first: SiteChunk }) {
  const law = index.id;
  const [chunks, setChunks] = useState<Map<number, SiteChunk>>(() => new Map([[first.index, first]]));
  const [range, setRange] = useState({ from: first.index, to: first.index });
  const [tocOpen, setTocOpen] = useState(false);
  const [panel, setPanel] = useState<'none' | 'search' | 'settings'>('none');
  const [popup, setPopup] = useState<PopupState | null>(null);
  const [hist, setHist] = useState<SiteArticle | null>(null);
  const [hlMenu, setHlMenu] = useState<HlMenu | null>(null);
  const [msg, setMsg] = useState('');
  const pending = useRef<{ unit?: string; art?: string } | null>(null);
  const anchor = useRef<{ el: Element; top: number } | null>(null);
  const hideT = useRef<ReturnType<typeof setTimeout>>(undefined);
  const pinned = useRef(false);
  useEffect(() => { pinned.current = !!popup?.pinned; }, [popup]);

  useEffect(() => primeChunk(first), [first]);

  const read = useUser((s) => s.read);
  const live = useMemo(() => index.arts.filter((a) => !a[3]), [index]);
  const nRead = useMemo(() => live.filter(([k]) => read[artId(law, k)]).length, [live, read, law]);
  const allRead = nRead === live.length && live.length > 0;

  // ---------- carregamento progressivo ----------
  const ensure = useCallback(async (k: number) => {
    if (k < 0 || k >= index.chunks) return;
    const c = await loadChunk(law, k);
    setChunks((m) => (m.has(k) ? m : new Map(m).set(k, c)));
  }, [law, index.chunks]);

  const extend = useCallback(async (dir: 1 | -1) => {
    const k = dir > 0 ? range.to + 1 : range.from - 1;
    if (k < 0 || k >= index.chunks) return;
    if (dir < 0) {
      // Mantém a posição de leitura ao inserir conteúdo acima.
      const el = document.querySelector('[data-art]');
      if (el) anchor.current = { el, top: el.getBoundingClientRect().top };
    }
    await ensure(k);
    setRange((r) => (dir > 0 ? { ...r, to: Math.max(r.to, k) } : { ...r, from: Math.min(r.from, k) }));
  }, [range, index.chunks, ensure]);

  useLayoutEffect(() => {
    if (anchor.current) {
      const { el, top } = anchor.current;
      anchor.current = null;
      window.scrollBy(0, el.getBoundingClientRect().top - top);
    }
  }, [range.from]);

  const bottom = useRef<HTMLDivElement>(null);
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const io = new IntersectionObserver((es) => {
      for (const e of es) if (e.isIntersecting) extend(e.target === bottom.current ? 1 : -1);
    }, { rootMargin: '900px 0px' });
    if (bottom.current) io.observe(bottom.current);
    if (top.current && range.from > 0) io.observe(top.current);
    return () => io.disconnect();
  }, [extend, range.from]);

  // ---------- navegação ----------
  const goTo = useCallback(async (artKey: string, unit?: string) => {
    const i = index.arts.findIndex((a) => a[0] === artKey);
    if (i < 0) {
      setMsg(`O art. ${artKey.replace('ADCT-', 'ADCT ')} não está nesta lei.`);
      return;
    }
    const k = index.arts[i][2];
    await ensure(k);
    pending.current = { art: artKey, unit };
    setRange((r) => (k >= r.from && k <= r.to ? { ...r } : { from: k, to: k }));
    setMsg('');
  }, [index.arts, ensure]);

  useLayoutEffect(() => {
    const p = pending.current;
    if (!p) return;
    const el = (p.unit && document.getElementById(p.unit)) || document.getElementById(`art-${p.art}`);
    if (!el) return;
    pending.current = null;
    el.scrollIntoView({ block: 'center' });
    el.classList.remove('flash');
    void (el as HTMLElement).offsetWidth;
    el.classList.add('flash');
    const a = index.arts.find((x) => x[0] === p.art);
    if (a) actions.setLast({ law, art: a[0], label: a[1] });
  });

  // #art-18 ou #cdc:art18:p1:iI na URL
  useEffect(() => {
    const onHash = () => {
      const h = decodeURIComponent(location.hash.slice(1));
      if (!h) return;
      const key = h.startsWith('art-') ? h.slice(4) : artKeyFromUnit(h);
      if (key) goTo(key, h.startsWith('art-') ? undefined : h);
    };
    onHash();
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, [goTo]);

  const goTarget = useCallback((t: SiteTarget) => {
    setPopup(null);
    if (!t.ok || !t.id) return;
    if (t.law === law) {
      history.pushState(null, '', `#${t.id}`);
      goTo(t.art!, t.id);
    } else location.href = `/lei/${t.law}/#${t.id}`;
  }, [law, goTo]);

  // "Continuar de onde parou": artigo no topo da tela.
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const io = new IntersectionObserver((es) => {
      const vis = es.filter((e) => e.isIntersecting).map((e) => e.target as HTMLElement);
      if (!vis.length) return;
      clearTimeout(t);
      t = setTimeout(() => {
        const key = vis[0].dataset.art!;
        const a = index.arts.find((x) => x[0] === key);
        if (a) actions.setLast({ law, art: a[0], label: a[1] });
      }, 600);
    }, { rootMargin: '-15% 0px -70% 0px' });
    document.querySelectorAll('[data-art]').forEach((el) => io.observe(el));
    return () => { io.disconnect(); clearTimeout(t); };
  }, [range, chunks, index.arts, law]);

  // ---------- pop-up das remissões ----------
  const allTargets = useMemo(() => {
    const t: Record<string, SiteTarget> = {};
    for (const c of chunks.values()) Object.assign(t, c.targets);
    return t;
  }, [chunks]);

  useEffect(() => {
    const canHover = matchMedia('(hover: hover)').matches;
    const open = (a: HTMLElement, pinned: boolean) => {
      const keys = (a.dataset.targets ?? '').split('\u0001');
      const r = a.getBoundingClientRect();
      setPopup({ targets: keys.map((k) => allTargets[k]).filter(Boolean), rect: { left: r.left, top: r.top, bottom: r.bottom }, pinned });
    };
    const over = (e: MouseEvent) => {
      if (!canHover) return;
      const a = (e.target as HTMLElement).closest('a.ref') as HTMLElement | null;
      if (a && !pinned.current) {
        clearTimeout(hideT.current);
        open(a, false);
      }
    };
    const out = (e: MouseEvent) => {
      if ((e.target as HTMLElement).closest('a.ref')) {
        clearTimeout(hideT.current);
        hideT.current = setTimeout(() => setPopup((p) => (p?.pinned ? p : null)), 250);
      }
    };
    const click = (e: MouseEvent) => {
      const a = (e.target as HTMLElement).closest('a.ref') as HTMLElement | null;
      if (a) {
        e.preventDefault();
        open(a, true);
      } else if (!(e.target as HTMLElement).closest('[role=dialog]')) setPopup(null);
    };
    const scroll = () => setPopup((p) => (p?.pinned ? p : null));
    document.addEventListener('mouseover', over);
    document.addEventListener('mouseout', out);
    document.addEventListener('click', click);
    window.addEventListener('scroll', scroll, { passive: true });
    return () => {
      document.removeEventListener('mouseover', over);
      document.removeEventListener('mouseout', out);
      document.removeEventListener('click', click);
      window.removeEventListener('scroll', scroll);
    };
  }, [allTargets]);

  // ---------- grifos ----------
  useEffect(() => {
    const up = (e: MouseEvent | TouchEvent) => {
      if ((e.target as HTMLElement).closest('[role=toolbar]')) return;
      setTimeout(() => {
        const sel = window.getSelection();
        const markEl = (e.target as HTMLElement).closest('mark.hl') as HTMLElement | null;
        if ((!sel || sel.isCollapsed) && markEl) {
          const box = markEl.closest('[data-text]') as HTMLElement;
          const r = markEl.getBoundingClientRect();
          setHlMenu({ unit: box.dataset.text!, s: 0, e: 0, x: r.left + r.width / 2, y: r.top, remove: +markEl.dataset.hl! });
          return;
        }
        if (!sel || sel.isCollapsed || !sel.rangeCount) return setHlMenu(null);
        const range = sel.getRangeAt(0);
        const box = (range.startContainer.parentElement?.closest('[data-text]') ?? null) as HTMLElement | null;
        if (!box || box !== range.endContainer.parentElement?.closest('[data-text]')) return setHlMenu(null);
        const pre = document.createRange();
        pre.setStart(box, 0);
        pre.setEnd(range.startContainer, range.startOffset);
        const s = pre.toString().length;
        const len = range.toString().length;
        if (len < 2) return setHlMenu(null);
        const r = range.getBoundingClientRect();
        setHlMenu({ unit: box.dataset.text!, s, e: s + len, x: r.left + r.width / 2, y: r.top });
      }, 0);
    };
    document.addEventListener('mouseup', up);
    document.addEventListener('touchend', up);
    return () => {
      document.removeEventListener('mouseup', up);
      document.removeEventListener('touchend', up);
    };
  }, []);

  // ---------- render ----------
  const visible: SiteChunk[] = [];
  for (let k = range.from; k <= range.to; k++) {
    const c = chunks.get(k);
    if (c) visible.push(c);
  }
  const lastLabel = useUser((s) => (s.last?.law === law ? s.last : undefined));

  return (
    <div className="reader-grid grid grid-cols-1 xl:grid-cols-[260px_minmax(0,1fr)]">
      <Toc index={index} open={tocOpen} onClose={() => setTocOpen(false)} onPick={(i) => goTo(index.arts[i][0])} />
      {tocOpen && <div className="fixed inset-0 z-30 bg-black/30 xl:hidden" onClick={() => setTocOpen(false)} aria-hidden />}
      <div className="doc min-w-0 px-4 pb-24 sm:px-[3vw]">
        <header className="reader-head relative z-20 -mx-4 border-b border-line px-4 lg:sticky lg:top-0 pb-3 pt-3 backdrop-blur sm:-mx-[3vw] sm:px-[3vw] lg:top-0">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h1 className="m-0 font-serif text-[clamp(20px,2.4vw,28px)] font-bold leading-tight">{index.title}</h1>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-mut">
                <span>{nRead} de {live.length} artigos lidos</span>
                <span className="bar w-36" role="progressbar" aria-valuenow={Math.round((100 * nRead) / (live.length || 1))} aria-valuemin={0} aria-valuemax={100} aria-label="Progresso de leitura">
                  <i style={{ width: `${(100 * nRead) / (live.length || 1)}%` }} />
                </span>
                <span>Atualizado em {fmt(index.updatedAt)}</span>
              </div>
            </div>
            <div className="chrome flex flex-wrap gap-2">
              <button className="btn-alt btn-sm xl:hidden" onClick={() => setTocOpen(true)}>Sumário</button>
              <button className="btn-alt btn-sm" aria-expanded={panel === 'search'} onClick={() => setPanel(panel === 'search' ? 'none' : 'search')}>Buscar</button>
              <button className="btn-alt btn-sm" aria-expanded={panel === 'settings'} onClick={() => setPanel(panel === 'settings' ? 'none' : 'settings')}>Aa</button>
              <a id="fonte" className="btn-alt btn-sm" href={index.url} target="_blank" rel="noopener">Fonte oficial</a>
            </div>
          </div>
          <div className="chrome mt-2 flex flex-wrap items-center gap-2">
            <form className="flex items-center gap-2" onSubmit={(e) => {
              e.preventDefault();
              const v = parseArtInput((e.currentTarget.elements.namedItem('goart') as HTMLInputElement).value);
              if (v) goTo(v);
            }}>
              <label htmlFor="goart" className="text-sm font-medium">Ir para o artigo</label>
              <input id="goart" name="goart" className="field !min-h-[36px] !w-24 !py-1" inputMode="text" placeholder="ex.: 18" />
              <button className="btn btn-sm" type="submit">Ir</button>
            </form>
            {lastLabel && <button className="btn-alt btn-sm" onClick={() => goTo(lastLabel.art)}>Continuar: {lastLabel.label.replace('Art.', 'art.')}</button>}
            <button className="btn-alt btn-sm" onClick={() => actions.setRead(live.map(([k]) => artId(law, k)), !allRead, true)}>
              {allRead ? 'Desmarcar a lei' : 'Marcar lei inteira como lida'}
            </button>
          </div>
          {msg && <p role="status" className="m-0 mt-2 text-sm text-acc">{msg}</p>}
          {panel === 'search' && <div className="mt-3"><LawSearch index={index} onPick={(u) => { const k = artKeyFromUnit(u); setPanel('none'); if (k) goTo(k, u); }} /></div>}
          {panel === 'settings' && <div className="mt-3"><ReadingSettings /></div>}
        </header>

        {range.from === 0 && (index.ementa || index.preamble.length > 0) && (
          <details className="mt-4 text-sm text-mut">
            <summary className="cursor-pointer">Ementa e preâmbulo</summary>
            {index.ementa && <p className="font-serif italic">{index.ementa}</p>}
            <p>{index.preamble.slice(0, 12).join(' · ')}</p>
            <p>Fonte: <a href={index.url} target="_blank" rel="noopener">{index.url}</a> · verificada em {fmt(index.collectedAt)}</p>
          </details>
        )}
        {range.from > 0 && (
          <div ref={top} className="py-4 text-center">
            <button className="btn-alt btn-sm" onClick={() => extend(-1)}>Carregar artigos anteriores</button>
          </div>
        )}

        {visible.map((c) => c.items.map((it, i) =>
          'h' in it ? (
            <h2 key={`${c.index}-h${i}`} className={`mb-3 mt-8 text-center font-sans font-bold leading-snug text-bind2 dark:text-ok ${index.headings[it.h].lv <= 2 ? 'text-[17px]' : 'text-[15px]'}`}>
              {index.headings[it.h].text}
            </h2>
          ) : (
            <Article key={it.id || it.key} art={it} law={law} targets={c.targets} prec={c.prec} onHistory={setHist} onGo={goTarget} />
          ),
        ))}
        <div ref={bottom} className="h-10" />
        {range.to < index.chunks - 1 && <p className="text-center text-sm text-mut">Carregando mais artigos…</p>}
        {range.to >= index.chunks - 1 && <p className="mt-8 text-center text-sm text-mut">Fim do texto. Fonte: <a href={index.url} target="_blank" rel="noopener">Planalto</a>.</p>}
      </div>
      <div className="chrome fixed inset-x-0 bottom-0 z-30 flex justify-center gap-2 border-t border-line bg-paper p-2 xl:hidden">
        <button className="btn-alt btn-sm" onClick={() => setTocOpen(true)}>Sumário</button>
        <button className="btn-alt btn-sm" onClick={() => { setPanel('search'); window.scrollTo({ top: 0 }); }}>Buscar</button>
        <button className="btn-alt btn-sm" onClick={() => { window.scrollTo({ top: 0 }); setTimeout(() => document.getElementById('goart')?.focus(), 50); }}>Ir para art.</button>
      </div>
      <Popup
        state={popup}
        onClose={() => setPopup(null)}
        onGo={goTarget}
        onHoverIn={() => clearTimeout(hideT.current)}
        onHoverOut={() => { hideT.current = setTimeout(() => setPopup((p) => (p?.pinned ? p : null)), 250); }}
      />
      {hist && <HistoryDialog law={law} art={hist} onClose={() => setHist(null)} />}
      {hlMenu && <HighlightMenu menu={hlMenu} onClose={() => setHlMenu(null)} />}
    </div>
  );
}
