-- TEST ONLY. Never run this in Supabase. It lets tests (and the local board server) set the time
-- the board functions see, by replacing board_now() from schema.sql with one that reads a stored
-- time when one is set. Run it after schema.sql.

create table if not exists public.board_test_clock (
  id boolean primary key default true check (id),
  at timestamptz not null
);
alter table public.board_test_clock enable row level security;
revoke all on table public.board_test_clock from public, anon, authenticated;

create or replace function public.board_clock(p_at timestamptz)
returns void
language sql volatile security definer
set search_path = public, pg_temp
as $$
  insert into public.board_test_clock (id, at) values (true, p_at)
  on conflict (id) do update set at = excluded.at
$$;

create or replace function public.board_now()
returns timestamptz
language sql stable security definer
set search_path = public, pg_temp
as $$ select coalesce((select at from public.board_test_clock where id), pg_catalog.now()) $$;

revoke all on function public.board_clock(timestamptz) from public, anon, authenticated;
revoke all on function public.board_now() from public, anon, authenticated;
