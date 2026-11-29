'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { getState } from '@/lib/store';
import type { SitePrecedent } from '@/src/site/types';
import { matcher } from './reader/Panels';

type Row = [string, string, string];
type Hit = { kind: 'lei' | 'juris' | 'nota'; id: string; href: string; label: string; text: string; at: number; len: number };

const shards = new Map<string, Promise<Row[]>>();
const loadShard = (id: string) => {
  if (!shards.has(id)) shards.set(id, fetch(`/data/search/${id}.json`).then((r) => r.json()));
  return shards.get(id)!;
};
let juris: Promise<SitePrecedent[]> | null = null;

/** Busca global: acentos ignorados, "aspas" para frase exata, filtros por lei e por tipo. */
export default function GlobalSearch({ laws }: { laws: { id: string; short: string }[] }) {
  const [q, setQ] = useState('');
  const [law, setLaw] = useState('');
  const [kind, setKind] = useState<'' | 'lei' | 'juris' | 'nota'>('');
  const [hits, setHits] = useState<Hit[] | null>(null);
  const [busy, setBusy] = useState(false);
  const seq = useRef(0);

  useEffect(() => {
    const p = new URLSearchParams(location.search);
    if (p.get('q')) setQ(p.get('q')!);
  }, []);

  useEffect(() => {
    const m = matcher(q);
    if (!m) return setHits(null);
    const my = ++seq.current;
    const t = setTimeout(async () => {
      setBusy(true);
      const out: Hit[] = [];
      const push = (h: Omit<Hit, 'at' | 'len'>) => {
        const r = m(h.text);
        if (r) out.push({ ...h, ...r });
      };
      if (!kind || kind === 'lei') {
        const ids = law ? [law] : laws.map((l) => l.id);
        const all = await Promise.all(ids.map(loadShard));
        all.forEach((rows, i) => {
          for (const [id, cite, text] of rows) {
            if (out.length >= 300) break;
            push({ kind: 'lei', id, href: `/lei/${ids[i]}/#${id}`, label: cite, text });
          }
        });
      }
      if (!kind || kind === 'juris') {
        juris ??= fetch('/data/juris.json').then((r) => r.json());
        for (const p of await juris) push({ kind: 'juris', id: p.id, href: p.units[0] ? `/lei/${p.units[0].split(':')[0]}/#${p.units[0]}` : '/juris/', label: p.label, text: p.text });
      }
      if (!kind || kind === 'nota') {
        for (const [unit, text] of Object.entries(getState().notes))
          if (!law || unit.startsWith(law + ':')) push({ kind: 'nota', id: 'n-' + unit, href: `/lei/${unit.split(':')[0]}/#${unit}`, label: `Anotação em ${unit}`, text });
      }
      if (my === seq.current) {
        setHits(out);
        setBusy(false);
      }
    }, 220);
    return () => clearTimeout(t);
  }, [q, law, kind, laws]);

  return (
    <div>
      <div className="flex flex-wrap gap-3" role="search">
        <label className="sr-only" htmlFor="gq">Buscar</label>
        <input id="gq" className="field max-w-xl" type="search" autoFocus placeholder='ex.: inversão do ônus da prova, "trinta dias"' value={q} onChange={(e) => setQ(e.target.value)} />
        <label className="sr-only" htmlFor="gl">Lei</label>
        <select id="gl" className="field !w-auto" value={law} onChange={(e) => setLaw(e.target.value)}>
          <option value="">Todas as leis</option>
          {laws.map((l) => <option key={l.id} value={l.id}>{l.short}</option>)}
        </select>
        <label className="sr-only" htmlFor="gk">Tipo</label>
        <select id="gk" className="field !w-auto" value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
          <option value="">Leis, súmulas e anotações</option><option value="lei">Só leis</option><option value="juris">Só jurisprudência</option><option value="nota">Só minhas anotações</option>
        </select>
      </div>
      <p className="text-sm text-mut" aria-live="polite">
        {busy ? 'Buscando… (a primeira busca baixa o texto das leis)' : hits ? `${hits.length}${hits.length >= 300 ? '+' : ''} resultado(s)` : 'Acentos são ignorados; use aspas para frase exata.'}
      </p>
      <ul className="m-0 list-none p-0">
        {hits?.map((h) => (
          <li key={h.kind + h.id} className="border-b border-line py-2.5">
            <Link href={h.href} className="text-sm font-semibold">{h.label}</Link>
            {h.kind !== 'lei' && <span className="tag ml-2">{h.kind === 'juris' ? 'jurisprudência' : 'anotação'}</span>}
            <p className="m-0 mt-0.5 font-serif text-[15px]">
              {h.at > 80 ? '…' + h.text.slice(h.at - 80, h.at) : h.text.slice(0, h.at)}
              <mark className="rounded bg-accs px-0.5 font-semibold text-acc">{h.text.slice(h.at, h.at + h.len)}</mark>
              {h.text.slice(h.at + h.len, h.at + h.len + 160)}{h.text.length > h.at + h.len + 160 ? '…' : ''}
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}
