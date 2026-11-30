'use client';
import Link from 'next/link';
import { useEffect, useState, useSyncExternalStore } from 'react';

type SyncMod = typeof import('@/lib/sync');
const CONFIGURED = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
const IDLE = { phase: 'off' as const, pending: 0 };

/** Entrar com e-mail (link ou código) ou Google; mostra o estado da sincronização. */
export default function AccountPanel() {
  const [mod, setMod] = useState<SyncMod | null>(null);
  useEffect(() => {
    if (CONFIGURED) import('@/lib/sync').then((m) => { m.startSync(); setMod(m); });
  }, []);
  const status = useSyncExternalStore(
    (f) => (mod ? mod.subscribeSync(f) : () => undefined),
    () => (mod ? mod.getSyncStatus() : IDLE),
    () => IDLE,
  );
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [confirming, setConfirming] = useState(false);
  const act = async (f: () => Promise<void>) => {
    setBusy(true); setErr('');
    try { await f(); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };

  if (!CONFIGURED)
    return (
      <section className="card" aria-labelledby="ac">
        <h2 id="ac" className="m-0 text-lg font-semibold">Conta e sincronização</h2>
        <p className="m-0 mt-1 text-sm text-mut">
          A sincronização entre celular e computador ainda não foi configurada neste site. Tudo funciona sem conta, salvo neste navegador — use o backup abaixo para levar o progresso para outro aparelho.
        </p>
      </section>
    );

  const signedIn = status.phase !== 'signed-out' && status.phase !== 'off';
  return (
    <section className="card grid gap-3" aria-labelledby="ac">
      <h2 id="ac" className="m-0 text-lg font-semibold">Conta e sincronização</h2>
      {signedIn ? (
        <>
          <p className="m-0 text-sm">Conectado como <b>{status.email}</b>.</p>
          <p className="m-0 text-sm text-mut" role="status">
            {status.phase === 'syncing' ? 'Sincronizando…'
              : status.phase === 'offline' ? `Sem conexão — ${status.pending} alteração(ões) esperando para subir.`
              : status.phase === 'error' ? `Erro ao sincronizar: ${status.error}`
              : `Sincronizado${status.lastSync ? ` às ${new Date(status.lastSync).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` : ''}.`}
          </p>
          <div className="flex flex-wrap gap-2">
            <button className="btn btn-sm" disabled={busy || status.phase === 'syncing'} onClick={() => act(() => mod!.syncNow())}>Sincronizar agora</button>
            <button className="btn-alt btn-sm" disabled={busy} onClick={() => act(() => mod!.signOut())}>Sair</button>
            {!confirming && <button className="btn-alt btn-sm" disabled={busy} onClick={() => setConfirming(true)}>Excluir conta</button>}
          </div>
          {confirming && (
            <div className="grid gap-2" role="group" aria-label="Confirmar exclusão da conta">
              <p className="m-0 text-sm">A conta e o progresso guardado no servidor serão apagados e não há como desfazer. O que está neste aparelho continua aqui.</p>
              <div className="flex flex-wrap gap-2">
                <button className="btn btn-sm" disabled={busy} onClick={() => act(async () => { await mod!.deleteAccount(); setConfirming(false); setSent(false); })}>Excluir definitivamente</button>
                <button className="btn-alt btn-sm" disabled={busy} onClick={() => setConfirming(false)}>Cancelar</button>
              </div>
            </div>
          )}
        </>
      ) : (
        <>
          <p className="m-0 text-sm text-mut">Entre para sincronizar lidos, anotações, grifos, flashcards e questões entre seus aparelhos. Sem conta, tudo continua funcionando neste navegador.</p>
          {!sent ? (
            <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); act(async () => { await mod!.sendMagicLink(email.trim()); setSent(true); }); }}>
              <label className="grow text-sm font-medium">E-mail
                <input type="email" required autoComplete="email" className="field mt-1" value={email} onChange={(e) => setEmail(e.target.value)} />
              </label>
              <button className="btn" disabled={busy || !mod}>Receber link de acesso</button>
            </form>
          ) : (
            <form className="grid gap-2" onSubmit={(e) => { e.preventDefault(); act(() => mod!.verifyCode(email.trim(), code.trim())); }}>
              <p className="m-0 text-sm" role="status">Enviamos um e-mail para <b>{email}</b>. Abra o link neste mesmo navegador — ou, se o e-mail trouxer um código, digite-o abaixo.</p>
              <div className="flex flex-wrap items-end gap-2">
                <label className="text-sm font-medium">Código
                  <input inputMode="numeric" autoComplete="one-time-code" className="field mt-1 !w-40" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 8))} />
                </label>
                <button className="btn" disabled={busy || code.length < 6}>Entrar</button>
                <button type="button" className="btn-alt" onClick={() => { setSent(false); setCode(''); }}>Usar outro e-mail</button>
              </div>
            </form>
          )}
          {mod?.googleEnabled && <button className="btn-alt justify-self-start" disabled={busy} onClick={() => act(() => mod.signInWithGoogle())}>Entrar com Google</button>}
        </>
      )}
      {err && <p role="alert" className="m-0 text-sm text-acc">{err}</p>}
      <p className="m-0 text-sm text-mut">Saiba o que é guardado na <Link href="/privacidade/">política de privacidade</Link>.</p>
    </section>
  );
}
