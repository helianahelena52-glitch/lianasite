'use client';
import type { ReactNode } from 'react';
import type { Highlight } from '@/lib/store';
import type { SiteRef, SiteTarget } from '@/src/site/types';

/** Trecho [a, b) do texto com os grifos aplicados. */
function marked(text: string, a: number, b: number, hls: Highlight[], key: string): ReactNode[] {
  const out: ReactNode[] = [];
  let i = a;
  for (const h of hls) {
    if (h.e <= a || h.s >= b) continue;
    const s = Math.max(h.s, a), e = Math.min(h.e, b);
    if (s > i) out.push(text.slice(i, s));
    out.push(<mark key={`${key}-${s}`} className={`hl hl-${h.c}`} data-hl={h.s}>{text.slice(s, e)}</mark>);
    i = e;
  }
  if (i < b) out.push(text.slice(i, b));
  return out;
}

/**
 * Texto de um dispositivo com as remissões como links e os grifos do usuário.
 * O texto renderizado é idêntico a `text`, para que a seleção do grifo use as mesmas posições.
 */
export default function RefText({ text, refs, hls, targets, lawHref }: {
  text: string;
  refs?: SiteRef[];
  hls: Highlight[];
  targets: Record<string, SiteTarget>;
  lawHref: (t: SiteTarget) => string;
}) {
  const nodes: ReactNode[] = [];
  let i = 0;
  for (const r of [...(refs ?? [])].sort((x, y) => x.s - y.s)) {
    if (r.s < i) continue;
    if (r.s > i) nodes.push(...marked(text, i, r.s, hls, `p${i}`));
    const ts = r.t.map((k) => targets[k]).filter(Boolean);
    const miss = ts.every((t) => !t.ok);
    const first = ts.find((t) => t.ok);
    nodes.push(
      <a
        key={`r${r.s}`}
        className={`ref${miss ? ' miss' : ''}`}
        href={first ? lawHref(first) : '#'}
        data-targets={r.t.join('\u0001')}
        aria-label={`${text.slice(r.s, r.e)} — ${ts.map((t) => t.label).join('; ')}`}
      >
        {marked(text, r.s, r.e, hls, `r${r.s}`)}
      </a>,
    );
    i = r.e;
  }
  if (i < text.length) nodes.push(...marked(text, i, text.length, hls, `p${i}`));
  return <>{nodes}</>;
}
