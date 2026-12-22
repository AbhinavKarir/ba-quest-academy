-- BA Quest Academy online board: tables and functions for Supabase (Postgres 15 or later).
--
-- Run this whole file in the Supabase SQL editor, then supabase/items.sql. It is safe to run again.
-- The browser never reads or writes the tables. It can only call the five board_* functions at the
-- end of this file, and each one checks the player's token, the items, the limits and the names
-- itself. Everything else is closed: row-level security is on with no policies, and the browser's
-- roles (anon, authenticated) have no rights on any table or helper. See supabase/README.md.

begin;

-- ---------- Tables ----------

-- One row per learner on the board. The token itself is never stored, only its SHA-256 hash.
create table if not exists public.players (
  id uuid primary key default gen_random_uuid(),
  token_hash bytea not null unique,
  nickname text not null,
  nickname_key text not null unique,
  class_code text,
  created_at timestamptz not null default now(),
  renamed_at timestamptz[] not null default '{}',
  constraint players_token_hash_size check (octet_length(token_hash) = 32),
  constraint players_nickname_format check (nickname ~ '^[A-Za-z0-9 _-]{3,20}$'),
  constraint players_class_format check (class_code is null or class_code ~ '^[A-Z0-9-]{3,24}$')
);

-- The allow-list of items a learner can finish, with their points. Filled by items.sql.
create table if not exists public.items (
  item_key text primary key,
  kind text not null,
  points int not null,
  constraint items_kind check (kind in ('task', 'quiz', 'expert', 'challenge', 'case')),
  constraint items_points check (points > 0),
  constraint items_key_kind check (item_key like kind || ':_%')
);

-- One row per finished item per player. Backfilled items (finished before joining) have
-- counts_weekly false, so they count toward all time but never toward a week.
create table if not exists public.events (
  player_id uuid not null references public.players (id) on delete cascade,
  item_key text not null references public.items (item_key),
  points int not null,
  counts_weekly boolean not null,
  created_at timestamptz not null default now(),
  primary key (player_id, item_key),
  constraint events_points check (points > 0)
);

-- Blocked words and reserved names for nicknames (and blocked words for class codes). Filled by items.sql.
-- A reserved name with prefix true also blocks every nickname that starts with it (abhinav, admin...).
-- A blocked word with whole_only true blocks only a key that is exactly that word, because it sits
-- inside real names or ordinary words (Harshita, Peacock, Scunthorpe); the rest block anywhere in the key.
create table if not exists public.blocked_words (
  word text primary key,
  reserved boolean not null default false,
  constraint blocked_words_plain check (word ~ '^[a-z]+$')
);
alter table public.blocked_words
  add column if not exists prefix boolean not null default false
  constraint blocked_words_prefix_reserved check (not prefix or reserved);
alter table public.blocked_words
  add column if not exists whole_only boolean not null default false
  constraint blocked_words_whole_only_blocked check (not (whole_only and reserved));

-- The owner can hide a player from every board (moderation, supabase/README.md). A hidden player
-- keeps their row, points and nickname; only the boards leave them out.
alter table public.players
  add column if not exists hidden boolean not null default false;

create index if not exists events_weekly_idx on public.events (created_at) where counts_weekly;
-- board_join counts recent joins with this index (the 1-minute and 24-hour limits).
create index if not exists players_created_idx on public.players (created_at);

alter table public.players enable row level security;
alter table public.items enable row level security;
alter table public.events enable row level security;
alter table public.blocked_words enable row level security;

-- Supabase may grant new tables to anon and authenticated by default; take every right back.
revoke all on table public.players, public.items, public.events, public.blocked_words
  from public, anon, authenticated;

-- ---------- Helpers (not callable from the browser) ----------

-- The one clock every function reads. Tests replace it (supabase/test-clock.sql); production never does.
create or replace function public.board_now()
returns timestamptz
language sql stable security definer
set search_path = public, pg_temp
as $$ select pg_catalog.now() $$;

create or replace function public.board_fail(p_reason text)
returns jsonb
language sql immutable security definer
set search_path = public, pg_temp
as $$ select pg_catalog.jsonb_build_object('ok', false, 'reason', p_reason) $$;

-- SHA-256 of a 64-character hex token, or null when the token is malformed.
create or replace function public.board_token_hash(p_token text)
returns bytea
language sql immutable security definer
set search_path = public, pg_temp
as $$
  select case when p_token ~ '^[0-9a-fA-F]{64}$'
    then pg_catalog.sha256(pg_catalog.decode(p_token, 'hex')) end
$$;

-- Lower case, no spaces, dashes or underscores, look-alikes mapped (0 o, 1 i, 3 e, 4 a, 5 s, 7 t, @ a, $ s).
-- Mirrored by normaliseNickname in scripts/board-keys.mjs.
create or replace function public.board_key(p_text text)
returns text
language sql immutable security definer
set search_path = public, pg_temp
as $$
  select pg_catalog.translate(
    pg_catalog.lower(pg_catalog.regexp_replace(coalesce(p_text, ''), '[ _-]', '', 'g')),
    '013457@$', 'oieastas')
$$;

-- A stricter key, used only to compare against reserved names, so look-alike letters cannot imitate
-- the owner, staff or the IIBA (AbhlnavKarir, Admln, Aclmin, lIBA): rn reads as m, vv as w, cl as d,
-- and l and | as i.
-- Real names are checked against blocked words with board_key alone, so Ilya, Carl and Arnav pass.
-- Takes a board_key. Mirrored by strictKey in scripts/board-keys.mjs.
create or replace function public.board_strict_key(p_key text)
returns text
language sql immutable security definer
set search_path = public, pg_temp
as $$
  select pg_catalog.translate(
    pg_catalog.replace(pg_catalog.replace(pg_catalog.replace(coalesce(p_key, ''), 'rn', 'm'), 'vv', 'w'), 'cl', 'd'),
    'l|', 'ii')
$$;

-- A blocked word anywhere in the key, a whole-only blocked word as the whole key, or (when asked)
-- a reserved name as the whole key or, for prefix names, at the start of the key, compared both
-- as it is and under the stricter look-alike key.
-- Mirrored by isBlockedKey in scripts/board-keys.mjs.
create or replace function public.board_is_blocked(p_key text, p_with_reserved boolean)
returns boolean
language sql stable security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.blocked_words w
     where (not w.reserved
            and (w.word = p_key or (not w.whole_only and pg_catalog.strpos(p_key, w.word) > 0)))
        or (w.reserved and p_with_reserved
            and (w.word = p_key
                 or (w.prefix and pg_catalog.starts_with(p_key, w.word))
                 or public.board_strict_key(w.word) = public.board_strict_key(p_key)
                 or (w.prefix and pg_catalog.starts_with(public.board_strict_key(p_key), public.board_strict_key(w.word)))))
  )
$$;

-- The nickname trimmed of spaces, as it is stored.
create or replace function public.board_nickname(p_nickname text)
returns text
language sql immutable security definer
set search_path = public, pg_temp
as $$ select pg_catalog.btrim(p_nickname, ' ') $$;

-- 'ok', 'nickname-format' or 'nickname-blocked'. Mirrored by checkNickname in scripts/board-keys.mjs.
create or replace function public.board_check_nickname(p_nickname text)
returns text
language plpgsql stable security definer
set search_path = public, pg_temp
as $$
declare
  v_nickname text := public.board_nickname(p_nickname);
  v_key text := public.board_key(v_nickname);
begin
  if v_nickname is null or v_nickname !~ '^[A-Za-z0-9 _-]{3,20}$' or pg_catalog.length(v_key) < 3 then
    return 'nickname-format';
  end if;
  if public.board_is_blocked(v_key, true) then
    return 'nickname-blocked';
  end if;
  return 'ok';
end
$$;

-- The class code trimmed of spaces and upper-cased; null when empty.
create or replace function public.board_class(p_class text)
returns text
language sql immutable security definer
set search_path = public, pg_temp
as $$ select nullif(pg_catalog.upper(pg_catalog.btrim(p_class, ' ')), '') $$;

-- 'ok', 'class-format' or 'class-blocked'. Mirrored by checkClass in scripts/board-keys.mjs.
create or replace function public.board_check_class(p_class text)
returns text
language plpgsql stable security definer
set search_path = public, pg_temp
as $$
declare
  v_class text := public.board_class(p_class);
begin
  if v_class is null then
    return 'ok';
  end if;
  if v_class !~ '^[A-Z0-9-]{3,24}$' then
    return 'class-format';
  end if;
  if public.board_is_blocked(public.board_key(v_class), false) then
    return 'class-blocked';
  end if;
  return 'ok';
end
$$;

-- ---------- Board functions (the browser's only way in) ----------

-- Join with a new token. Joins are taken one at a time, at most 30 a minute and 300 in any 24 hours
-- across the board, and the board holds at most 5,000 players (so a script cannot fill the free
-- database). Each limit answers busy.
create or replace function public.board_join(p_token text, p_nickname text, p_class text default null)
returns jsonb
language plpgsql volatile security definer
set search_path = public, pg_temp
as $$
declare
  v_hash bytea := public.board_token_hash(p_token);
  v_nickname text := public.board_nickname(p_nickname);
  v_class text := public.board_class(p_class);
  v_now timestamptz := public.board_now();
  v_verdict text;
  v_constraint text;
begin
  if v_hash is null then
    return public.board_fail('token');
  end if;
  -- A re-send of a join that already committed (its reply was lost) is recognised before the
  -- content checks, so it still reads as already-joined after the word list changes.
  if exists (select 1 from public.players where token_hash = v_hash) then
    return public.board_fail('already-joined');
  end if;
  v_verdict := public.board_check_nickname(p_nickname);
  if v_verdict <> 'ok' then
    return public.board_fail(v_verdict);
  end if;
  v_verdict := public.board_check_class(p_class);
  if v_verdict <> 'ok' then
    return public.board_fail(v_verdict);
  end if;

  perform pg_catalog.pg_advisory_xact_lock(7316201);

  if exists (select 1 from public.players where token_hash = v_hash) then
    return public.board_fail('already-joined');
  end if;
  if (select count(*) from public.players where created_at > v_now - interval '1 minute') >= 30 then
    return public.board_fail('busy');
  end if;
  if (select count(*) from public.players where created_at > v_now - interval '24 hours') >= 300 then
    return public.board_fail('busy');
  end if;
  if (select count(*) from public.players) >= 5000 then
    return public.board_fail('busy');
  end if;
  if exists (select 1 from public.players where nickname_key = public.board_key(v_nickname)) then
    return public.board_fail('nickname-taken');
  end if;

  begin
    insert into public.players (token_hash, nickname, nickname_key, class_code, created_at)
    values (v_hash, v_nickname, public.board_key(v_nickname), v_class, v_now);
  exception when unique_violation then
    -- Only a clash on the nickname key means the name is taken. Any other clash (the token hash,
    -- which the lock and the check above make unreachable in practice) is reported as busy, so the
    -- learner simply tries again.
    get stacked diagnostics v_constraint = constraint_name;
    return public.board_fail(case when v_constraint = 'players_nickname_key_key' then 'nickname-taken' else 'busy' end);
  end;

  return pg_catalog.jsonb_build_object('ok', true, 'nickname', v_nickname);
end
$$;

-- Record finished items. Points come from the items table only; unknown, malformed and repeated
-- items are skipped, as are ids over 120 characters. At most 200 items a call; at most 60 new weekly items per player in 10 minutes.
-- Backfilled items (p_backfill) never count toward a week, so they are not rate limited.
create or replace function public.board_submit(p_token text, p_items jsonb, p_backfill boolean default false)
returns jsonb
language plpgsql volatile security definer
set search_path = public, pg_temp
as $$
declare
  v_hash bytea := public.board_token_hash(p_token);
  v_backfill boolean := coalesce(p_backfill, false);
  v_now timestamptz := public.board_now();
  v_player uuid;
  v_total int;
  v_keys text[];
  v_added int;
  v_points int;
  v_recent int;
begin
  if v_hash is null then
    return public.board_fail('token');
  end if;
  if p_items is null or pg_catalog.jsonb_typeof(p_items) <> 'array' then
    return public.board_fail('items');
  end if;
  v_total := pg_catalog.jsonb_array_length(p_items);
  if v_total > 200 then
    return public.board_fail('too-many');
  end if;

  -- Locks the player's row, so two calls for one player run one after the other.
  select id into v_player from public.players where token_hash = v_hash for update;
  if not found then
    return public.board_fail('not-joined');
  end if;

  select coalesce(pg_catalog.array_agg(i.item_key), '{}'), count(*)::int, coalesce(sum(i.points), 0)::int
    into v_keys, v_added, v_points
    from public.items i
   where i.item_key in (
           select (x.el ->> 'kind') || ':' || (x.el ->> 'id')
             from pg_catalog.jsonb_array_elements(p_items) as x (el)
            where pg_catalog.jsonb_typeof(x.el) = 'object'
              and pg_catalog.jsonb_typeof(x.el -> 'kind') = 'string'
              and pg_catalog.jsonb_typeof(x.el -> 'id') = 'string'
              and x.el ->> 'kind' in ('task', 'quiz', 'expert', 'challenge', 'case')
              and pg_catalog.length(x.el ->> 'id') <= 120)
     and not exists (select 1 from public.events e where e.player_id = v_player and e.item_key = i.item_key);

  if not v_backfill and v_added > 0 then
    select count(*) into v_recent
      from public.events
     where player_id = v_player and counts_weekly and created_at > v_now - interval '10 minutes';
    if v_recent + v_added > 60 then
      return public.board_fail('slow-down');
    end if;
  end if;

  insert into public.events (player_id, item_key, points, counts_weekly, created_at)
  select v_player, i.item_key, i.points, not v_backfill, v_now
    from public.items i
   where i.item_key = any (v_keys);

  return pg_catalog.jsonb_build_object('ok', true, 'added', v_added, 'points', v_points, 'skipped', v_total - v_added);
end
$$;

-- Change the nickname and class code (null or empty clears the class). At most 3 a day.
create or replace function public.board_rename(p_token text, p_nickname text, p_class text)
returns jsonb
language plpgsql volatile security definer
set search_path = public, pg_temp
as $$
declare
  v_hash bytea := public.board_token_hash(p_token);
  v_nickname text := public.board_nickname(p_nickname);
  v_class text := public.board_class(p_class);
  v_now timestamptz := public.board_now();
  v_player public.players%rowtype;
  v_recent timestamptz[];
  v_verdict text;
  v_constraint text;
begin
  if v_hash is null then
    return public.board_fail('token');
  end if;
  v_verdict := public.board_check_nickname(p_nickname);
  if v_verdict <> 'ok' then
    return public.board_fail(v_verdict);
  end if;
  v_verdict := public.board_check_class(p_class);
  if v_verdict <> 'ok' then
    return public.board_fail(v_verdict);
  end if;

  select * into v_player from public.players where token_hash = v_hash for update;
  if not found then
    return public.board_fail('not-joined');
  end if;
  if v_player.nickname = v_nickname and v_player.class_code is not distinct from v_class then
    return pg_catalog.jsonb_build_object('ok', true, 'nickname', v_nickname);
  end if;

  v_recent := array(select t from pg_catalog.unnest(v_player.renamed_at) as t where t > v_now - interval '24 hours');
  if pg_catalog.cardinality(v_recent) >= 3 then
    return public.board_fail('slow-down');
  end if;
  if exists (
    select 1 from public.players where nickname_key = public.board_key(v_nickname) and id <> v_player.id
  ) then
    return public.board_fail('nickname-taken');
  end if;

  begin
    update public.players
       set nickname = v_nickname,
           nickname_key = public.board_key(v_nickname),
           class_code = v_class,
           renamed_at = v_recent || v_now
     where id = v_player.id;
  exception when unique_violation then
    -- Only a clash on the nickname key means the name is taken. Any other clash (the token hash,
    -- which the lock and the check above make unreachable in practice) is reported as busy, so the
    -- learner simply tries again.
    get stacked diagnostics v_constraint = constraint_name;
    return public.board_fail(case when v_constraint = 'players_nickname_key_key' then 'nickname-taken' else 'busy' end);
  end;

  return pg_catalog.jsonb_build_object('ok', true, 'nickname', v_nickname);
end
$$;

-- Leave the board: deletes the player and, by cascade, every event. Safe to repeat.
create or replace function public.board_leave(p_token text)
returns jsonb
language plpgsql volatile security definer
set search_path = public, pg_temp
as $$
declare
  v_hash bytea := public.board_token_hash(p_token);
begin
  if v_hash is null then
    return public.board_fail('token');
  end if;
  delete from public.players where token_hash = v_hash;
  return pg_catalog.jsonb_build_object('ok', true);
end
$$;

-- The top 50 for this week (from Monday 00:00 Toronto time) or all time, optionally for one class.
-- Equal points share a rank (1, 1, 3); among them, whoever reached the total first is listed first.
-- Hidden players (moderation) are left out of the rows and the ranks.
-- me is the caller's own place, only when p_token matches a visible player (and they are in the class
-- asked for); a hidden caller gets null, as anyone who is not on that board does.
-- Declared volatile although it only reads: PostgREST lets the browser call stable functions with GET,
-- which would put the token in the URL (and so in logs). Volatile functions are POST only.
create or replace function public.board_top(p_period text, p_class text default null, p_token text default null)
returns jsonb
language plpgsql volatile security definer
set search_path = public, pg_temp
as $$
declare
  v_now timestamptz := public.board_now();
  v_week date := pg_catalog.date_trunc('week', v_now at time zone 'America/Toronto')::date;
  v_from timestamptz := v_week::timestamp at time zone 'America/Toronto';
  v_to timestamptz := (v_week + 7)::timestamp at time zone 'America/Toronto';
  v_class text := public.board_class(p_class);
  v_hash bytea := public.board_token_hash(p_token);
  v_me public.players%rowtype;
  v_rows jsonb;
  v_me_rank int;
  v_me_points int;
  v_me_json jsonb := null;
begin
  if p_period is null or p_period not in ('week', 'all') then
    return public.board_fail('period');
  end if;
  if v_class is not null and v_class !~ '^[A-Z0-9-]{3,24}$' then
    return public.board_fail('class-format');
  end if;
  if v_hash is not null then
    select * into v_me from public.players
     where token_hash = v_hash and not hidden and (v_class is null or class_code = v_class);
  end if;

  with scored as (
    select p.id, p.nickname, p.nickname_key, p.class_code,
           sum(e.points)::int as points, max(e.created_at) as reached
      from public.players p
      join public.events e on e.player_id = p.id
     where not p.hidden
       and (v_class is null or p.class_code = v_class)
       and (p_period = 'all' or (e.counts_weekly and e.created_at >= v_from and e.created_at < v_to))
     group by p.id
  ), ranked as (
    select s.*,
           -- Standard competition ranking: ties share a rank and the next rank skips past
           -- them (1, 1, 3), so a rank always says how many players are ahead.
           pg_catalog.rank() over (order by s.points desc)::int as rank,
           pg_catalog.row_number() over (order by s.points desc, s.reached, s.nickname_key) as pos
      from scored s
  )
  select coalesce(
           pg_catalog.jsonb_agg(
             pg_catalog.jsonb_build_object('rank', r.rank, 'nickname', r.nickname, 'class', r.class_code, 'points', r.points)
             order by r.pos
           ) filter (where r.pos <= 50),
           '[]'::jsonb),
         max(r.rank) filter (where r.id = v_me.id),
         max(r.points) filter (where r.id = v_me.id)
    into v_rows, v_me_rank, v_me_points
    from ranked r;

  if v_me.id is not null then
    v_me_json := pg_catalog.jsonb_build_object('rank', v_me_rank, 'nickname', v_me.nickname, 'points', coalesce(v_me_points, 0));
  end if;

  return pg_catalog.jsonb_build_object(
    'ok', true,
    'rows', v_rows,
    'me', v_me_json,
    'weekStart', pg_catalog.to_char(v_week, 'YYYY-MM-DD'));
end
$$;

-- ---------- Who may call what ----------

revoke all on function public.board_now() from public, anon, authenticated;
revoke all on function public.board_fail(text) from public, anon, authenticated;
revoke all on function public.board_token_hash(text) from public, anon, authenticated;
revoke all on function public.board_key(text) from public, anon, authenticated;
revoke all on function public.board_strict_key(text) from public, anon, authenticated;
revoke all on function public.board_is_blocked(text, boolean) from public, anon, authenticated;
revoke all on function public.board_nickname(text) from public, anon, authenticated;
revoke all on function public.board_check_nickname(text) from public, anon, authenticated;
revoke all on function public.board_class(text) from public, anon, authenticated;
revoke all on function public.board_check_class(text) from public, anon, authenticated;

revoke all on function public.board_join(text, text, text) from public, anon, authenticated;
revoke all on function public.board_submit(text, jsonb, boolean) from public, anon, authenticated;
revoke all on function public.board_rename(text, text, text) from public, anon, authenticated;
revoke all on function public.board_leave(text) from public, anon, authenticated;
revoke all on function public.board_top(text, text, text) from public, anon, authenticated;

grant execute on function public.board_join(text, text, text) to anon, authenticated;
grant execute on function public.board_submit(text, jsonb, boolean) to anon, authenticated;
grant execute on function public.board_rename(text, text, text) to anon, authenticated;
grant execute on function public.board_leave(text) to anon, authenticated;
grant execute on function public.board_top(text, text, text) to anon, authenticated;

-- Ask Supabase's API (PostgREST) to pick up the new functions straight away.
notify pgrst, 'reload schema';

commit;
