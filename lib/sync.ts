'use client';
/**
 * Sincronização entre aparelhos (Supabase). Só é carregada quando NEXT_PUBLIC_SUPABASE_URL e
 * NEXT_PUBLIC_SUPABASE_ANON_KEY estão definidas no build.
 *
 * - Cada mudança local vira registros pendentes (fila no IndexedDB, funciona offline).
 * - push: envia a fila (upsert). O banco recusa alteração mais antiga que a guardada (ver supabase/schema.sql).
 * - pull: busca o que mudou desde o último cursor e aplica o que for mais novo que o local.
 * - Primeira sincronização de uma conta: baixa tudo; o que só existe neste aparelho é enviado.
 */
import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js';
import { applyRecords, diffStates, recId, toRecords, type Kind, type Rec } from '@/src/sync/records';
import { idbGet, idbSet } from './persist';
import { getState, onCommit, replaceFromRemote } from './store';

const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY_ = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
export const syncConfigured = Boolean(URL_ && KEY_);
export const googleEnabled = process.env.NEXT_PUBLIC_SUPABASE_GOOGLE === '1';

let client: SupabaseClient | null = null;
export function supabase(): SupabaseClient | null {
  if (!syncConfigured) return null;
  client ??= createClient(URL_!, KEY_!, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' } });
  return client;
}

interface Pending extends Rec { t: number }
interface Meta {
  userId: string | null;
  lastPull: string | null;
  /** Horário (client_ts) da versão conhecida de cada registro. */
  ts: Record<string, number>;
  pending: Record<string, Pending>;
}
const META_KEY = 'sync-meta';
let meta: Meta = { userId: null, lastPull: null, ts: {}, pending: {} };
const saveMeta = () => idbSet(META_KEY, meta);

// ---------- estado observável (para a tela da conta) ----------
export interface SyncStatus { phase: 'off' | 'signed-out' | 'syncing' | 'ok' | 'error' | 'offline'; email?: string; lastSync?: string; error?: string; pending: number }
let status: SyncStatus = { phase: syncConfigured ? 'signed-out' : 'off', pending: 0 };
const subs = new Set<() => void>();
const setStatus = (p: Partial<SyncStatus>) => {
  status = { ...status, ...p, pending: Object.keys(meta.pending).length };
  subs.forEach((f) => f());
};
export const getSyncStatus = () => status;
export const subscribeSync = (f: () => void) => (subs.add(f), () => void subs.delete(f));

let session: Session | null = null;
let started = false;
let pushT: ReturnType<typeof setTimeout> | undefined;
let running: Promise<void> | null = null;

const BATCH = 500;

async function pull(sb: SupabaseClient, firstSync: boolean): Promise<Set<string>> {
  const seen = new Set<string>();
  for (;;) {
    let q = sb.from('user_records').select('kind,key,value,client_ts,updated_at').order('updated_at', { ascending: true }).limit(1000);
    if (meta.lastPull) q = q.gt('updated_at', meta.lastPull);
    const { data, error } = await q;
    if (error) throw error;
    const rows = (data ?? []) as { kind: Kind; key: string; value: unknown; client_ts: number; updated_at: string }[];
    const apply: Rec[] = [];
    for (const r of rows) {
      const id = recId(r);
      seen.add(id);
      const local = meta.pending[id];
      if (local && local.t > r.client_ts) continue; // a versão local é mais nova e vai subir
      if (firstSync || r.client_ts >= (meta.ts[id] ?? 0)) {
        apply.push({ kind: r.kind, key: r.key, value: r.value });
        meta.ts[id] = r.client_ts;
        if (local) delete meta.pending[id];
      }
    }
    if (apply.length) replaceFromRemote(applyRecords(getState(), apply));
    if (rows.length) meta.lastPull = rows[rows.length - 1].updated_at;
    if (rows.length < 1000) break;
  }
  return seen;
}

async function push(sb: SupabaseClient) {
  const items = Object.values(meta.pending);
  for (let i = 0; i < items.length; i += BATCH) {
    const chunk = items.slice(i, i + BATCH);
    const { error } = await sb.from('user_records').upsert(
      chunk.map((p) => ({ kind: p.kind, key: p.key, value: p.value, client_ts: p.t })),
      { onConflict: 'user_id,kind,key' },
    );
    if (error) throw error;
    for (const p of chunk) {
      const id = recId(p);
      // Só tira da fila se não mudou de novo enquanto enviava.
      if (meta.pending[id]?.t === p.t) delete meta.pending[id];
      meta.ts[id] = p.t;
    }
  }
}

/** Sincroniza agora (envia a fila e busca as novidades). */
export function syncNow(): Promise<void> {
  if (running) return running;
  running = (async () => {
    const sb = supabase();
    if (!sb || !session) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) return setStatus({ phase: 'offline' });
    setStatus({ phase: 'syncing', error: undefined });
    try {
      const firstSync = meta.userId !== session.user.id;
      if (firstSync) meta = { userId: session.user.id, lastPull: null, ts: {}, pending: {} };
      const remote = await pull(sb, firstSync);
      if (firstSync) {
        // O que só existe neste aparelho sobe para a conta.
        const now = Date.now();
        for (const [id, r] of toRecords(getState())) if (!remote.has(id)) meta.pending[id] = { ...r, t: now };
      }
      await push(sb);
      await saveMeta();
      setStatus({ phase: 'ok', lastSync: new Date().toISOString() });
    } catch (e) {
      await saveMeta();
      setStatus({ phase: 'error', error: (e as Error).message ?? String(e) });
    }
  })().finally(() => {
    running = null;
  });
  return running;
}

/** Liga a sincronização (chamado uma vez pelo layout). */
export async function startSync() {
  if (started || !syncConfigured) return;
  started = true;
  meta = (await idbGet<Meta>(META_KEY)) ?? meta;
  const sb = supabase()!;
  // Mudanças locais entram na fila.
  onCommit((prev, next, origin) => {
    if (origin !== 'local') return;
    const now = Date.now();
    for (const r of diffStates(prev, next)) {
      const id = recId(r);
      meta.pending[id] = { ...r, t: now };
      meta.ts[id] = now;
    }
    saveMeta();
    setStatus({});
    clearTimeout(pushT);
    if (session) pushT = setTimeout(syncNow, 1500);
  });
  const { data } = await sb.auth.getSession();
  session = data.session;
  setStatus({ phase: session ? 'ok' : 'signed-out', email: session?.user.email ?? undefined });
  sb.auth.onAuthStateChange((event, s) => {
    session = s;
    setStatus({ phase: s ? status.phase === 'signed-out' ? 'ok' : status.phase : 'signed-out', email: s?.user.email ?? undefined });
    if (event === 'SIGNED_IN' || event === 'INITIAL_SESSION') syncNow();
  });
  if (session) syncNow();
  const wake = () => document.visibilityState === 'visible' && syncNow();
  document.addEventListener('visibilitychange', wake);
  window.addEventListener('online', () => syncNow());
  setInterval(() => document.visibilityState === 'visible' && syncNow(), 60_000);
}

// ---------- conta ----------
export async function sendMagicLink(email: string) {
  const sb = supabase();
  if (!sb) throw new Error('Sincronização não configurada.');
  const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: `${location.origin}/conta/` } });
  if (error) throw new Error(error.message);
}

export async function verifyCode(email: string, token: string) {
  const sb = supabase();
  if (!sb) throw new Error('Sincronização não configurada.');
  const { error } = await sb.auth.verifyOtp({ email, token, type: 'email' });
  if (error) throw new Error(error.message);
}

export async function signInWithGoogle() {
  const sb = supabase();
  if (!sb) throw new Error('Sincronização não configurada.');
  const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: `${location.origin}/conta/` } });
  if (error) throw new Error(error.message);
}

/** Sai da conta. O progresso continua neste aparelho (e na conta). */
export async function signOut() {
  await supabase()?.auth.signOut();
  meta = { userId: null, lastPull: null, ts: {}, pending: {} };
  await saveMeta();
  setStatus({ phase: 'signed-out', email: undefined });
}

/** Apaga a conta e tudo o que está no servidor. O progresso continua neste aparelho. */
export async function deleteAccount() {
  const sb = supabase();
  if (!sb || !session) throw new Error('Entre na conta antes de excluí-la.');
  clearTimeout(pushT);
  await running; // não apaga no meio de um envio
  const { error } = await sb.rpc('delete_own_account');
  if (error) throw new Error(error.message);
  // O usuário não existe mais no servidor: encerra só a sessão local.
  await sb.auth.signOut({ scope: 'local' });
  meta = { userId: null, lastPull: null, ts: {}, pending: {} };
  await saveMeta();
  setStatus({ phase: 'signed-out', email: undefined });
}
