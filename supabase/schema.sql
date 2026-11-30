-- Vade Mecum Vivo — sincronização do progresso (Supabase / Postgres).
-- Cole este arquivo inteiro no SQL Editor do Supabase e clique em "Run". Pode rodar de novo sem problema.
--
-- Cada item do progresso (artigo lido, anotação, grifo, flashcard, resposta…) é um registro.
-- Entre aparelhos vence a alteração mais recente de cada registro (client_ts, em milissegundos).
-- Segurança: cada pessoa só lê e grava os próprios registros (Row Level Security).

create table if not exists public.user_records (
  user_id    uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  kind       text        not null check (kind in ('read','bulk','note','fav','hot','hl','card','cardEdit','custom','suspended','err','myq','answer','last','settings')),
  key        text        not null check (length(key) <= 500),
  value      jsonb,                                   -- null = apagado
  client_ts  bigint      not null,                    -- quando o aparelho fez a alteração
  updated_at timestamptz not null default now(),      -- quando o servidor recebeu (cursor da sincronização)
  primary key (user_id, kind, key)
);

create index if not exists user_records_pull on public.user_records (user_id, updated_at);

alter table public.user_records enable row level security;

drop policy if exists "ler os próprios registros" on public.user_records;
create policy "ler os próprios registros" on public.user_records
  for select using (auth.uid() = user_id);

drop policy if exists "criar os próprios registros" on public.user_records;
create policy "criar os próprios registros" on public.user_records
  for insert with check (auth.uid() = user_id);

drop policy if exists "alterar os próprios registros" on public.user_records;
create policy "alterar os próprios registros" on public.user_records
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Uma alteração mais antiga nunca sobrescreve uma mais nova; e o cursor avança a cada gravação.
create or replace function public.user_records_lww() returns trigger
language plpgsql as $$
begin
  if tg_op = 'UPDATE' and new.client_ts < old.client_ts then
    return old;
  end if;
  new.updated_at := clock_timestamp();
  return new;
end $$;

drop trigger if exists user_records_lww on public.user_records;
create trigger user_records_lww before insert or update on public.user_records
  for each row execute function public.user_records_lww();

-- Limite de tamanho por registro (protege contra abuso da conta gratuita).
alter table public.user_records drop constraint if exists user_records_value_size;
alter table public.user_records add constraint user_records_value_size check (pg_column_size(value) < 65536);

-- Exclusão da conta pela própria pessoa (LGPD, art. 18). Apaga o usuário que está conectado;
-- os registros dele em user_records são apagados junto (on delete cascade).
create or replace function public.delete_own_account() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'não autenticado';
  end if;
  delete from auth.users where id = auth.uid();
end $$;

revoke all on function public.delete_own_account() from public, anon;
grant execute on function public.delete_own_account() to authenticated;
