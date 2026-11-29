'use client';
import Link from 'next/link';
import type { SitePrecedent, SiteTarget } from '@/src/site/types';

export const targetHref = (t: SiteTarget) => `/lei/${t.law}/#${t.id}`;

const strip = (s: string, n = 220) => (s.length > n ? s.slice(0, n).replace(/\s\S*$/, '') + '…' : s);

export function TargetCard({ t, onGo }: { t: SiteTarget; onGo?: (t: SiteTarget) => void }) {
  if (!t.ok)
    return (
      <div className="tg miss">
        <b className="t">{t.label}</b>
        <p className="m-0 text-[13px] text-mut">{t.why}</p>
      </div>
    );
  return (
    <div className="tg">
      <b className="t">{t.label}</b>
      {t.lead && <p className="ld">{strip(t.lead)}</p>}
      <div className="body">
        {t.lines?.map(([l, x], i) => (
          <p key={i} className={`m-0 ${l.startsWith('  ') ? 'pl-4' : ''} ${i ? 'mt-1' : ''}`}>
            {l && <b className="font-sans text-[12.5px]">{l.trim()} </b>}
            {x}
          </p>
        ))}
      </div>
      <Link
        href={targetHref(t)}
        className="mt-1.5 inline-block text-[12.5px] font-semibold"
        onClick={(e) => {
          if (onGo) {
            e.preventDefault();
            onGo(t);
          }
        }}
      >
        Ir ao texto
      </Link>
    </div>
  );
}

export function PrecedentCard({ p }: { p: SitePrecedent }) {
  return (
    <div className="tg sum">
      <b className="t">
        {p.label}
        {p.status !== 'vigente' && <span className="ml-1.5 rounded-full bg-paper px-1.5 py-px text-[11px] uppercase text-mut">{p.status}</span>}
      </b>
      <p className={`m-0 ${p.status !== 'vigente' ? 'text-mut line-through decoration-1' : ''}`}>{p.text}</p>
    </div>
  );
}
