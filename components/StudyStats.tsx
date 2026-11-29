'use client';
import { useEffect, useMemo, useState } from 'react';
import { dailyCounts, streak, toISO } from '@/lib/progress';
import { actions, useUser } from '@/lib/store';

/** Hoje (data local), atualizado na virada do dia. Vazio no servidor (página estática). */
export function useToday(): string {
  const [d, setD] = useState('');
  useEffect(() => {
    const tick = () => setD(toISO(new Date()));
    tick();
    const t = setInterval(tick, 60_000);
    return () => clearInterval(t);
  }, []);
  return d;
}

export function useStudy() {
  const read = useUser((s) => s.read);
  const bulk = useUser((s) => s.bulk);
  const goal = useUser((s) => s.settings.goal);
  const today = useToday();
  const counts = useMemo(() => dailyCounts(read, bulk), [read, bulk]);
  const st = useMemo(() => (today ? streak(counts, goal, today) : null), [counts, goal, today]);
  return { read, counts, goal, today, st, total: Object.keys(read).length };
}

function Tile({ label, value, sub, children }: { label: string; value: React.ReactNode; sub?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="card">
      <p className="m-0 text-sm text-mut">{label}</p>
      <p className="m-0 mt-1 font-sans text-[clamp(26px,3vw,36px)] font-semibold leading-none tabular-nums">{value}</p>
      {sub && <p className="m-0 mt-1.5 text-sm text-mut">{sub}</p>}
      {children}
    </div>
  );
}

/** Painéis: hoje × meta, sequência, total lido. */
export default function StudyStats({ totalArts, editGoal }: { totalArts: number; editGoal?: boolean }) {
  const { st, goal, total } = useStudy();
  const [editing, setEditing] = useState(false);
  const today = st?.today ?? 0;
  const pct = Math.min(100, Math.round((100 * today) / goal));
  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-3" data-testid="study-stats">
      <Tile
        label="Lidos hoje"
        value={<>{today}<span className="text-base font-normal text-mut"> / {goal}</span></>}
        sub={st ? (st.doneToday ? 'Meta do dia cumprida.' : `Faltam ${st.missing} para a meta.`) : ' '}
      >
        <span className="bar mt-2 block" role="progressbar" aria-label="Meta do dia" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${pct}%` }} /></span>
        {editGoal && (
          editing ? (
            <form className="mt-2 flex items-center gap-2" onSubmit={(e) => {
              e.preventDefault();
              const v = +(new FormData(e.currentTarget).get('goal') as string);
              if (v >= 1 && v <= 500) actions.setSettings({ goal: Math.round(v) });
              setEditing(false);
            }}>
              <label htmlFor="goal" className="text-sm">Meta diária</label>
              <input id="goal" name="goal" type="number" min={1} max={500} defaultValue={goal} className="field !min-h-[36px] !w-20 !py-1" autoFocus />
              <button className="btn btn-sm">Salvar</button>
            </form>
          ) : (
            <button className="mt-2 text-sm font-semibold text-ref underline-offset-2 hover:underline min-h-[36px]" onClick={() => setEditing(true)}>Mudar a meta diária</button>
          )
        )}
      </Tile>
      <Tile
        label="Sequência"
        value={<>{st?.current ?? 0}<span className="text-base font-normal text-mut"> {st?.current === 1 ? 'dia' : 'dias'}</span></>}
        sub={st ? <>Recorde: {st.best} {st.best === 1 ? 'dia' : 'dias'}{!st.doneToday && st.current > 0 ? ' · leia hoje para manter' : ''}</> : ' '}
      />
      <Tile
        label="Lidos no total"
        value={<>{total.toLocaleString('pt-BR')}<span className="text-base font-normal text-mut"> / {totalArts.toLocaleString('pt-BR')}</span></>}
        sub={`${totalArts ? ((100 * total) / totalArts).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) : 0}% do acervo`}
      />
    </div>
  );
}
