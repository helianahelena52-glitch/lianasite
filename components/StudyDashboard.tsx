'use client';
import Link from 'next/link';
import { useMemo } from 'react';
import { lastWeeks, thisWeek } from '@/lib/progress';
import { useUser } from '@/lib/store';
import type { SiteCatalogEntry } from '@/src/site/types';
import ColumnChart from './ColumnChart';
import { useReadByLaw } from './LawList';
import StudyStats, { useStudy } from './StudyStats';

const fmt = (iso: string) => iso.split('-').reverse().join('/');
/** "cdc:art18" → { law: 'cdc', key: '18' }; "cf88:adct:art10" → ADCT-10. */
const parseArt = (id: string) => {
  const m = /^([a-z0-9_]+)(:adct)?:art(.+)$/.exec(id);
  return m ? { law: m[1], key: (m[2] ? 'ADCT-' : '') + m[3] } : null;
};

export default function StudyDashboard({ catalog }: { catalog: SiteCatalogEntry[] }) {
  const { counts, goal, today, read } = useStudy();
  const bulk = useUser((s) => s.bulk);
  const last = useUser((s) => s.last);
  const byLaw = useReadByLaw();
  const totalArts = catalog.reduce((n, l) => n + l.arts, 0);
  const week = useMemo(() => (today ? thisWeek(counts, today) : []), [counts, today]);
  const weeks = useMemo(() => (today ? lastWeeks(counts, today, 12) : []), [counts, today]);
  const todayIdx = week.findIndex((d) => d.start === today);
  const started = catalog.filter((l) => byLaw[l.id]).sort((a, b) => byLaw[b.id] / b.arts - byLaw[a.id] / a.arts);
  const recent = useMemo(
    () => Object.entries(read).filter(([id]) => !bulk[id]).sort((a, b) => b[1].localeCompare(a[1])).slice(0, 12),
    [read, bulk],
  );
  const short = (law: string) => catalog.find((c) => c.id === law)?.short ?? law.toUpperCase();
  const weekTotal = week.reduce((n, d) => n + d.count, 0);

  return (
    <div className="flex flex-col gap-8">
      <StudyStats totalArts={totalArts} editGoal />

      {last && (
        <p className="m-0">
          <Link href={`/lei/${last.law}/#art-${last.art}`} className="btn-acc">
            Continuar de onde parou: {short(last.law)}, {last.label.replace('Art.', 'art.')}
          </Link>
        </p>
      )}

      <section aria-labelledby="sem" className="card">
        <h2 id="sem" className="mb-1 mt-0 font-serif text-xl font-bold">O que você leu por semana</h2>
        <p className="mb-4 mt-0 text-sm text-mut">
          {weekTotal} {weekTotal === 1 ? 'artigo' : 'artigos'} nesta semana. Artigos marcados com “marcar lei inteira” contam no progresso, mas não na meta do dia nem na sequência.
        </p>
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
          {today && <ColumnChart title="Esta semana, por dia" data={week} goal={goal} highlight={todayIdx} />}
          {today && <ColumnChart title="Últimas 12 semanas" data={weeks} highlight={weeks.length - 1} />}
        </div>
      </section>

      <section aria-labelledby="leis">
        <h2 id="leis" className="mb-3 mt-0 font-serif text-xl font-bold">Progresso por lei</h2>
        {started.length === 0 ? (
          <p className="text-mut">Você ainda não marcou nenhum artigo como lido. Abra uma lei em <Link href="/leis/">Leis</Link> e use “Marcar como lido” no fim de cada artigo.</p>
        ) : (
          <ul className="m-0 list-none p-0">
            {started.map((l) => {
              const r = Math.min(byLaw[l.id], l.arts);
              const pct = Math.round((100 * r) / l.arts);
              return (
                <li key={l.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 border-b border-line py-3 sm:grid-cols-[180px_minmax(0,1fr)_auto]">
                  <Link href={`/lei/${l.id}/`} className="font-semibold">{l.short}</Link>
                  <span className="bar col-span-2 block sm:col-span-1" aria-hidden><i style={{ width: `${pct}%` }} /></span>
                  <span className="text-sm tabular-nums text-mut sm:order-none">{r} / {l.arts} · {pct}%</span>
                </li>
              );
            })}
          </ul>
        )}
        <p className="text-sm text-mut">O progresso por título, capítulo e seção aparece no sumário de cada lei.</p>
      </section>

      {recent.length > 0 && (
        <section aria-labelledby="rec">
          <h2 id="rec" className="mb-3 mt-0 font-serif text-xl font-bold">Lidos recentemente</h2>
          <ul className="m-0 list-none p-0">
            {recent.map(([id, day]) => {
              const a = parseArt(id);
              if (!a) return null;
              return (
                <li key={id} className="flex justify-between gap-3 border-b border-line py-2 text-sm">
                  <Link href={`/lei/${a.law}/#art-${a.key}`}>{short(a.law)}, art. {a.key.replace('ADCT-', 'ADCT ')}</Link>
                  <span className="text-mut">{fmt(day)}</span>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
