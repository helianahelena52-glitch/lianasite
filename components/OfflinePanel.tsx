'use client';
import { useCallback, useEffect, useState } from 'react';
import type { SiteLawIndex } from '@/src/site/types';

const DATA_CACHE = 'vmv-data';
const files = (ix: SiteLawIndex) => [
  `/data/laws/${ix.id}/index.json`,
  ...Array.from({ length: ix.chunks }, (_, k) => `/data/laws/${ix.id}/${k}.json`),
  `/data/study/${ix.id}.json`,
  `/data/search/${ix.id}.json`,
  `/lei/${ix.id}/`,
];

/** Baixa o texto completo de uma lei para ler (e estudar) sem internet. */
export async function downloadLaw(id: string, onProgress?: (done: number, total: number) => void) {
  const ix = (await (await fetch(`/data/laws/${id}/index.json`)).json()) as SiteLawIndex;
  const list = files(ix);
  const cache = await caches.open(DATA_CACHE);
  let done = 0;
  for (const u of list) {
    const res = await fetch(u, { cache: 'reload' });
    if (!res.ok) throw new Error(`Falha ao baixar ${u}`);
    await cache.put(u, res);
    onProgress?.(++done, list.length);
  }
}

async function isDownloaded(id: string) {
  const cache = await caches.open(DATA_CACHE);
  const ixRes = await cache.match(`/data/laws/${id}/index.json`);
  if (!ixRes) return false;
  const ix = (await ixRes.json()) as SiteLawIndex;
  return Boolean(await cache.match(`/data/laws/${id}/${ix.chunks - 1}.json`)) && Boolean(await cache.match(`/data/study/${id}.json`));
}

async function removeLaw(id: string) {
  const cache = await caches.open(DATA_CACHE);
  for (const req of await cache.keys()) {
    const p = new URL(req.url).pathname;
    if (p.startsWith(`/data/laws/${id}/`) || p === `/data/study/${id}.json` || p === `/data/search/${id}.json`) await cache.delete(req);
  }
}

export default function OfflinePanel({ catalog }: { catalog: { id: string; short: string }[] }) {
  const supported = typeof window !== 'undefined' && 'caches' in window;
  const [have, setHave] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState<{ id: string; done: number; total: number } | null>(null);
  const [err, setErr] = useState('');
  const refresh = useCallback(async () => {
    if (!('caches' in window)) return;
    const out: Record<string, boolean> = {};
    for (const l of catalog) out[l.id] = await isDownloaded(l.id);
    setHave(out);
  }, [catalog]);
  useEffect(() => { refresh(); }, [refresh]);

  return (
    <section className="card grid gap-3" aria-labelledby="off">
      <div>
        <h2 id="off" className="m-0 text-lg font-semibold">Leis para ler offline</h2>
        <p className="m-0 mt-1 text-sm text-mut">
          Instale o site no celular (no navegador, “Adicionar à tela inicial” ou “Instalar app”). As leis que você abre ficam guardadas aos poucos; para ter uma lei inteira sem internet — texto, remissões, busca, flashcards e questões —, baixe-a aqui.
        </p>
      </div>
      {!supported ? <p className="m-0 text-sm text-mut">Este navegador não permite guardar páginas para uso offline.</p> : (
        <ul className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(230px,1fr))] gap-2 p-0">
          {catalog.map((l) => (
            <li key={l.id} className="flex items-center justify-between gap-2 rounded-[10px] border border-line px-3 py-1.5 text-sm">
              <span>{l.short}{have[l.id] && <span className="ml-1.5 text-ok" aria-label="disponível offline">✓</span>}</span>
              {busy?.id === l.id ? (
                <span className="text-mut" role="status">{busy.done}/{busy.total}</span>
              ) : have[l.id] ? (
                <button className="btn-alt btn-sm" disabled={!!busy} onClick={async () => { await removeLaw(l.id); refresh(); }}>Remover</button>
              ) : (
                <button className="btn-alt btn-sm" disabled={!!busy} aria-label={`Baixar ${l.short} para ler offline`} onClick={async () => {
                  setErr('');
                  setBusy({ id: l.id, done: 0, total: 1 });
                  try {
                    await downloadLaw(l.id, (done, total) => setBusy({ id: l.id, done, total }));
                  } catch (e) {
                    setErr((e as Error).message);
                  }
                  setBusy(null);
                  refresh();
                }}>Baixar</button>
              )}
            </li>
          ))}
        </ul>
      )}
      {err && <p role="alert" className="m-0 text-sm text-acc">{err}</p>}
    </section>
  );
}
