'use client';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { actions, useUser } from '@/lib/store';
import { loadPrecedents, loadUnits } from '@/lib/study-data';
import type { SiteCatalogEntry } from '@/src/site/types';

const TYPE_LABEL: Record<string, string> = { ce: 'Certo ou errado', mc: 'Complete a lacuna', dp: 'Qual é o dispositivo?', sum: 'Qual súmula?', link: 'Súmula ↔ dispositivo', my: 'Minhas questões', disc: 'Discursiva (IA)' };
const pct = (a: number, b: number) => (b ? Math.round((100 * a) / b) : 0);

function Table({ title, rows }: { title: string; rows: { label: string; ok: number; n: number }[] }) {
  return (
    <section className="card">
      <h3 className="mb-2 mt-0 text-base font-semibold">{title}</h3>
      {!rows.length ? <p className="m-0 text-sm text-mut">Sem respostas ainda.</p> : (
        <table className="w-full border-collapse text-left text-sm">
          <thead><tr><th className="border-b border-line py-1.5 font-semibold">{title.split(' ').at(-1) === 'lei' ? 'Lei' : 'Tipo'}</th><th className="border-b border-line py-1.5 text-right font-semibold">Respondidas</th><th className="w-[40%] border-b border-line py-1.5 pl-3 font-semibold">Acertos</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.label}>
                <td className="border-b border-line py-1.5">{r.label}</td>
                <td className="border-b border-line py-1.5 text-right tabular-nums">{r.n}</td>
                <td className="border-b border-line py-1.5 pl-3">
                  <span className="flex items-center gap-2"><span className="bar block flex-1" aria-hidden><i style={{ width: `${pct(r.ok, r.n)}%` }} /></span><span className="w-10 text-right tabular-nums">{pct(r.ok, r.n)}%</span></span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

export function Stats({ catalog }: { catalog: SiteCatalogEntry[] }) {
  const answers = useUser((s) => s.answers);
  const short = (id: string) => (id === 'juris' ? 'Jurisprudência' : catalog.find((c) => c.id === id)?.short ?? (id || 'Sem lei'));
  const { total, ok, byLaw, byType, exams } = useMemo(() => {
    const group = (key: (a: (typeof answers)[number]) => string) => {
      const m = new Map<string, { ok: number; n: number }>();
      for (const a of answers) {
        const k = key(a);
        const g = m.get(k) ?? { ok: 0, n: 0 };
        g.n++;
        if (a.ok) g.ok++;
        m.set(k, g);
      }
      return [...m.entries()].sort((x, y) => y[1].n - x[1].n);
    };
    return {
      total: answers.length,
      ok: answers.filter((a) => a.ok).length,
      byLaw: group((a) => a.law).map(([k, v]) => ({ label: short(k), ...v })),
      byType: group((a) => a.type).map(([k, v]) => ({ label: TYPE_LABEL[k] ?? k, ...v })),
      exams: group((a) => a.exam ?? '').filter(([k]) => k).map(([k, v]) => ({ id: k, at: answers.find((a) => a.exam === k)!.at, ...v })).sort((a, b) => b.at.localeCompare(a.at)),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [answers]);
  return (
    <div className="grid gap-4">
      <div className="grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-3" data-testid="q-stats">
        <div className="card"><p className="m-0 text-sm text-mut">Respondidas</p><p className="m-0 mt-1 text-3xl font-semibold tabular-nums">{total}</p></div>
        <div className="card"><p className="m-0 text-sm text-mut">Acertos</p><p className="m-0 mt-1 text-3xl font-semibold tabular-nums">{total ? `${pct(ok, total)}%` : '—'}</p></div>
        <div className="card"><p className="m-0 text-sm text-mut">Simulados feitos</p><p className="m-0 mt-1 text-3xl font-semibold tabular-nums">{exams.length}</p></div>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Table title="Acertos por lei" rows={byLaw} />
        <Table title="Acertos por tipo" rows={byType} />
      </div>
      {exams.length > 0 && (
        <section className="card">
          <h3 className="mb-2 mt-0 text-base font-semibold">Simulados</h3>
          <ul className="m-0 list-none p-0 text-sm">
            {exams.slice(0, 20).map((e) => (
              <li key={e.id} className="flex justify-between border-b border-line py-1.5"><span>{new Date(e.at).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</span><span className="tabular-nums">{e.ok} de {e.n} ({pct(e.ok, e.n)}%)</span></li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

/** Caderno de erros: o que você errou e ainda não acertou depois. */
export function ErrorBook({ catalog, onRetry }: { catalog: SiteCatalogEntry[]; onRetry: (law: string) => void }) {
  const errs = useUser((s) => s.errs);
  const [texts, setTexts] = useState<Record<string, { cite: string; text: string; law: string }>>({});
  const keys = Object.keys(errs);
  useEffect(() => {
    const laws = [...new Set(keys.filter((k) => k.includes(':')).map((k) => k.split(':')[0]))];
    Promise.all([...laws.map(loadUnits), loadPrecedents()]).then((res) => {
      const out: typeof texts = {};
      for (const list of res.slice(0, -1) as Awaited<ReturnType<typeof loadUnits>>[]) for (const u of list) if (errs[u.id]) out[u.id] = { cite: u.cite, text: u.text, law: u.law };
      for (const p of res.at(-1) as Awaited<ReturnType<typeof loadPrecedents>>) if (errs[p.id]) out[p.id] = { cite: p.label, text: p.text, law: 'juris' };
      setTexts(out);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [keys.join('|')]);
  const byLaw = new Map<string, string[]>();
  for (const k of keys) {
    const law = texts[k]?.law ?? (k.includes(':') ? k.split(':')[0] : 'juris');
    byLaw.set(law, [...(byLaw.get(law) ?? []), k]);
  }
  if (!keys.length) return <p className="text-mut">Seu caderno de erros está vazio. As questões que você errar aparecem aqui até você acertá-las.</p>;
  return (
    <div className="grid gap-6">
      {[...byLaw.entries()].map(([law, ks]) => (
        <section key={law} aria-labelledby={`er-${law}`}>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h3 id={`er-${law}`} className="m-0 text-base font-semibold">{law === 'juris' ? 'Jurisprudência' : catalog.find((c) => c.id === law)?.short ?? law} ({ks.length})</h3>
            <button className="btn btn-sm" onClick={() => onRetry(law)}>Refazer questões destes</button>
          </div>
          <ul className="m-0 list-none p-0">
            {ks.map((k) => (
              <li key={k} className="border-b border-line py-2.5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    {k.includes(':') ? <Link href={`/lei/${k.split(':')[0]}/#${k}`} className="text-sm font-semibold">{texts[k]?.cite ?? k}</Link> : <b className="text-sm">{texts[k]?.cite ?? k}</b>}
                    <span className="ml-2 text-xs text-mut">errou {errs[k]}×</span>
                    {texts[k] && <p className="m-0 mt-1 font-serif text-[15px]">{texts[k].text}</p>}
                  </div>
                  <button className="btn-alt btn-sm flex-none" onClick={() => actions.clearErr(k)}>Remover</button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
