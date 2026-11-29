'use client';
import Link from 'next/link';
import { useMemo } from 'react';
import { useUser } from '@/lib/store';
import type { SiteCatalogEntry } from '@/src/site/types';

const GROUPS: [string, string][] = [['constituicao', 'Constituição'], ['codigo', 'Códigos'], ['estatuto', 'Estatutos'], ['lei', 'Leis']];
const fmt = (iso?: string) => (iso ? iso.slice(0, 10).split('-').reverse().join('/') : '—');

/** Lidos por lei: conta artigos marcados (ids "lei:art…"). */
export function useReadByLaw(): Record<string, number> {
  const read = useUser((s) => s.read);
  return useMemo(() => {
    const out: Record<string, number> = {};
    for (const id in read) {
      const law = id.slice(0, id.indexOf(':'));
      out[law] = (out[law] ?? 0) + 1;
    }
    return out;
  }, [read]);
}

export default function LawList({ catalog, compact }: { catalog: SiteCatalogEntry[]; compact?: boolean }) {
  const read = useReadByLaw();
  return (
    <div className="flex flex-col gap-8">
      {GROUPS.map(([g, name]) => {
        const laws = catalog.filter((l) => (l.group ?? 'lei') === g);
        if (!laws.length) return null;
        return (
          <section key={g} aria-labelledby={`g-${g}`}>
            <h2 id={`g-${g}`} className="mb-3 font-serif text-2xl font-bold">{name}</h2>
            <ul className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-3 p-0">
              {laws.map((l) => {
                const r = Math.min(read[l.id] ?? 0, l.arts);
                const pct = l.arts ? Math.round((100 * r) / l.arts) : 0;
                return (
                  <li key={l.id}>
                    <Link href={`/lei/${l.id}/`} className="card block h-full text-ink no-underline hover:border-ref">
                      <div className="flex items-baseline justify-between gap-2">
                        <h3 className="m-0 text-lg font-semibold">{l.short}</h3>
                        {pct === 100 ? <span className="tag !bg-oks !text-ok">lida</span> : r > 0 ? <span className="text-xs text-mut">{pct}%</span> : null}
                      </div>
                      <p className="mb-3 mt-1 text-sm text-mut">{l.title}</p>
                      <span className="bar block" aria-hidden><i style={{ width: `${pct}%` }} /></span>
                      <p className="m-0 mt-1.5 text-xs text-mut">
                        {r} de {l.arts} artigos{!compact && <> · atualizado em {fmt(l.updatedAt)}</>}
                      </p>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
