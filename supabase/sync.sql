-- Spirits Brief: read status and Saved items shared across devices.
-- Run once in the SQL editor of the spirits-collection app's Supabase project. It adds one table and two
-- functions and touches nothing else.
--
-- The table has row level security on and no policies, so the public (anon) key can't read
-- or list it. The site reaches it only through the two functions below, and only with the
-- private sync code, which the site generates (32 random characters).

create table if not exists public.spirits_brief_sync (
  code text primary key,
  state jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.spirits_brief_sync enable row level security;
revoke all on public.spirits_brief_sync from anon, authenticated;

create or replace function public.spirits_brief_sync_get(p_code text)
returns jsonb
language sql
security definer
set search_path = public
as $$
  select state from public.spirits_brief_sync where code = p_code and length(p_code) >= 24;
$$;

create or replace function public.spirits_brief_sync_put(p_code text, p_state jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if length(p_code) < 24 then
    raise exception 'sync code too short';
  end if;
  if pg_column_size(p_state) > 2000000 then
    raise exception 'state too large';
  end if;
  insert into public.spirits_brief_sync (code, state, updated_at)
  values (p_code, p_state, now())
  on conflict (code) do update set state = excluded.state, updated_at = now();
end;
$$;

revoke all on function public.spirits_brief_sync_get(text) from public;
revoke all on function public.spirits_brief_sync_put(text, jsonb) from public;
grant execute on function public.spirits_brief_sync_get(text) to anon;
grant execute on function public.spirits_brief_sync_put(text, jsonb) to anon;
