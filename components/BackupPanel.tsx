'use client';
import { useRef, useState } from 'react';
import { makeBackup, parseBackup, summarize } from '@/lib/backup';
import { actions, getState, today, type UserState } from '@/lib/store';

/** Exportar e importar o progresso em arquivo, e zerar o progresso deste aparelho. */
export default function BackupPanel() {
  const file = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<UserState | null>(null);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);

  const download = () => {
    const blob = new Blob([JSON.stringify(makeBackup(getState()))], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vade-mecum-vivo-backup-${today()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setMsg('Backup baixado. Guarde o arquivo num lugar seguro (e-mail, Drive…).');
  };

  const pick = async (f: File | undefined) => {
    setErr(''); setMsg(''); setPending(null);
    if (!f) return;
    try {
      setPending(parseBackup(await f.text()));
    } catch (e) {
      setErr((e as Error).message);
    }
    if (file.current) file.current.value = '';
  };

  const cur = summarize(getState());
  const inc = pending ? summarize(pending) : null;
  const Row = ({ label, k }: { label: string; k: keyof typeof cur }) => (
    <tr><td className="border-b border-line py-1">{label}</td><td className="border-b border-line py-1 text-right tabular-nums">{cur[k]}</td><td className="border-b border-line py-1 text-right tabular-nums">{inc?.[k]}</td></tr>
  );

  return (
    <section className="card grid gap-4" aria-labelledby="bk">
      <div>
        <h2 id="bk" className="m-0 text-lg font-semibold">Backup</h2>
        <p className="m-0 mt-1 text-sm text-mut">Sem conta, seu progresso fica só neste navegador. Baixe um backup de vez em quando — ele serve também para passar o progresso para outro aparelho. A chave da API do Claude não entra no arquivo.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <button className="btn" onClick={download}>Baixar backup</button>
        <label className="btn-alt cursor-pointer">
          Restaurar de um arquivo…
          <input ref={file} type="file" accept="application/json,.json" className="sr-only" onChange={(e) => pick(e.target.files?.[0])} aria-label="Arquivo de backup" />
        </label>
      </div>
      {pending && inc && (
        <div className="rounded-[12px] border border-line p-3">
          <p className="m-0 mb-2 text-sm font-semibold">O que tem no arquivo</p>
          <table className="w-full max-w-md border-collapse text-sm">
            <thead><tr><th className="border-b border-line py-1 text-left font-semibold"></th><th className="border-b border-line py-1 text-right font-semibold">Neste aparelho</th><th className="border-b border-line py-1 text-right font-semibold">No arquivo</th></tr></thead>
            <tbody>
              <Row label="Artigos lidos" k="read" />
              <Row label="Anotações" k="notes" />
              <Row label="Grifos" k="highlights" />
              <Row label="Flashcards estudados" k="cards" />
              <Row label="Respostas a questões" k="answers" />
              <Row label="Questões próprias" k="myQuestions" />
            </tbody>
          </table>
          <div className="mt-3 flex flex-wrap gap-2">
            <button className="btn btn-sm" onClick={() => { actions.restore(pending, 'merge'); setPending(null); setMsg('Backup juntado ao progresso deste aparelho.'); }}>Juntar com o que já tenho</button>
            <button className="btn-alt btn-sm" onClick={() => { actions.restore(pending, 'replace'); setPending(null); setMsg('Progresso substituído pelo do backup.'); }}>Substituir tudo pelo backup</button>
            <button className="btn-alt btn-sm" onClick={() => setPending(null)}>Cancelar</button>
          </div>
        </div>
      )}
      {msg && <p role="status" className="m-0 text-sm text-ok">{msg}</p>}
      {err && <p role="alert" className="m-0 text-sm text-acc">{err}</p>}
      <div className="border-t border-line pt-3">
        {!confirmReset ? (
          <button className="text-sm font-semibold text-acc min-h-tap" onClick={() => setConfirmReset(true)}>Apagar todo o progresso deste aparelho…</button>
        ) : (
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span>Isso apaga lidos, anotações, grifos, flashcards e questões deste aparelho. Baixe um backup antes.</span>
            <button className="btn-acc btn-sm" onClick={() => { actions.resetAll(); setConfirmReset(false); setMsg('Progresso apagado.'); }}>Apagar tudo</button>
            <button className="btn-alt btn-sm" onClick={() => setConfirmReset(false)}>Cancelar</button>
          </div>
        )}
      </div>
    </section>
  );
}
