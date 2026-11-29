'use client';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { norm } from '@/src/core/text';
import type { SitePrecedent } from '@/src/site/types';

/** "cdc:art3:p2" → "CDC, art. 3, § 2" (rótulo curto para o link). */
function unitLabel(id: string) {
  const m = /^([a-z0-9]+)(?::adct)?:art([\w-]+)(?::(pu|p[\w-]+))?(?::i([IVXLCDM-]+))?(?::a(\w))?/.exec(id);
  if (!m) return id;
  return `${m[1].toUpperCase()}, art. ${m[2]}${m[3] ? (m[3] === 'pu' ? ', par. único' : ', § ' + m[3].slice(1)) : ''}${m[4] ? ', ' + m[4] : ''}${m[5] ? ', ' + m[5] + ')' : ''}`;
}

export default function JurisList({ items }: { items: SitePrecedent[] }) {
  const [q, setQ] = useState('');
  const [court, setCourt] = useState('');
  const [status, setStatus] = useState('');
  const list = useMemo(() => {
    const nq = norm(q.trim());
    return items
      .filter((p) => (!court || p.court === court) && (!status || p.status === status) && (!nq || norm(`${p.label} ${p.text}`).includes(nq)))
      .sort((a, b) => a.court.localeCompare(b.court) || a.kind.localeCompare(b.kind) || 0);
  }, [items, q, court, status]);
  return (
    <>
      <div className="mb-4 flex flex-wrap gap-3">
        <label className="sr-only" htmlFor="jq">Buscar enunciado</label>
        <input id="jq" className="field max-w-md" type="search" placeholder="Buscar por número ou palavra" value={q} onChange={(e) => setQ(e.target.value)} />
        <label className="sr-only" htmlFor="jc">Tribunal</label>
        <select id="jc" className="field !w-auto" value={court} onChange={(e) => setCourt(e.target.value)}>
          <option value="">Todos os tribunais</option><option>STF</option><option>STJ</option><option>TST</option>
        </select>
        <label className="sr-only" htmlFor="js">Situação</label>
        <select id="js" className="field !w-auto" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">Todas as situações</option><option value="vigente">Vigentes</option><option value="cancelada">Canceladas</option><option value="superada">Superadas</option>
        </select>
      </div>
      <p className="text-sm text-mut" aria-live="polite">{list.length} enunciado(s)</p>
      <ul className="m-0 list-none p-0">
        {list.map((p) => (
          <li key={p.id} className="border-b border-line py-3">
            <div className="flex flex-wrap items-center gap-2">
              <b className="text-sm">{p.label}</b>
              {p.status !== 'vigente' && <span className="tag">{p.status}</span>}
            </div>
            <p className={`m-0 mt-1 font-serif text-[16px] ${p.status !== 'vigente' ? 'text-mut line-through' : ''}`}>{p.text}</p>
            {p.units.length > 0 && (
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {p.units.map((u) => (
                  <Link key={u} href={`/lei/${u.split(':')[0]}/#${u}`} className="rounded-full bg-refs px-2.5 py-1 text-xs font-semibold text-ref no-underline">
                    {unitLabel(u)}
                  </Link>
                ))}
              </div>
            )}
          </li>
        ))}
      </ul>
      <p className="mt-6 text-sm text-mut">
        Para acrescentar enunciados, use <code>npm run juris -- import arquivo.txt</code> (um por linha, ex.: <code>Súmula 297 do STJ: … [cdc 3 §2]</code>). Veja o README.
      </p>
    </>
  );
}
