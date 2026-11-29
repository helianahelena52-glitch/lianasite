'use client';
import { useEffect, useState } from 'react';
import { loadIndex, type Scope } from '@/lib/study-data';
import type { SiteCatalogEntry, SiteHeading } from '@/src/site/types';

/** Escolha do que estudar: lei, título/capítulo, só lidos, só favoritos, só errados. */
export default function ScopePicker({ catalog, value, onChange, idPrefix }: {
  catalog: SiteCatalogEntry[];
  value: Scope;
  onChange: (s: Scope) => void;
  idPrefix: string;
}) {
  // `pos` = posição no sumário completo (é o que o escopo guarda e o que index.paths referencia).
  const [heads, setHeads] = useState<(SiteHeading & { pos: number })[]>([]);
  useEffect(() => {
    setHeads([]);
    if (value.law !== 'juris')
      loadIndex(value.law).then((ix) => setHeads(ix.headings.map((h, pos) => ({ ...h, pos })).filter((h) => h.arts > 0))).catch(() => setHeads([]));
  }, [value.law]);
  const id = (s: string) => `${idPrefix}-${s}`;
  return (
    <fieldset className="m-0 grid gap-3 border-0 p-0 sm:grid-cols-2">
      <legend className="sr-only">O que estudar</legend>
      <div>
        <label htmlFor={id('law')} className="mb-1 block text-sm font-medium">Lei</label>
        <select id={id('law')} className="field" value={value.law} onChange={(e) => onChange({ ...value, law: e.target.value, heading: undefined })}>
          {catalog.map((l) => <option key={l.id} value={l.id}>{l.short} — {l.title}</option>)}
          <option value="juris">Só jurisprudência (súmulas)</option>
        </select>
      </div>
      <div>
        <label htmlFor={id('head')} className="mb-1 block text-sm font-medium">Título, capítulo ou seção</label>
        <select
          id={id('head')}
          className="field"
          disabled={value.law === 'juris' || !heads.length}
          value={value.heading ?? ''}
          onChange={(e) => onChange({ ...value, heading: e.target.value === '' ? undefined : +e.target.value })}
        >
          <option value="">A lei inteira</option>
          {heads.map((h) => (
            <option key={h.pos} value={h.pos}>
              {' '.repeat(Math.max(0, h.lv - 1) * 2)}{h.text.length > 90 ? h.text.slice(0, 88) + '…' : h.text}
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-wrap gap-x-5 sm:col-span-2">
        {([['onlyRead', 'Só o que já li'], ['onlyFav', 'Só favoritos e mais cobrados'], ['onlyErr', 'Só o que errei']] as const).map(([k, label]) => (
          <label key={k} className="flex min-h-tap items-center gap-2 text-sm font-medium">
            <input type="checkbox" className="h-5 w-5" checked={value[k]} onChange={(e) => onChange({ ...value, [k]: e.target.checked })} />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
