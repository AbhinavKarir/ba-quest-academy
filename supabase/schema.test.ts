// @vitest-environment node
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { XP } from '../src/progress/game';
import {
  BOARD_KINDS,
  BOARD_POINTS,
  checkClass,
  checkNickname,
  itemKey,
  normaliseClass,
  normaliseNickname,
  strictKey,
} from '../scripts/board-keys.mjs';
import { boardWords, buildItemsSql, contentItems } from '../scripts/board-items.mjs';
import * as browser from '../src/leaderboard/nickname';
import { FIRST_NAMES, MUST_BLOCK, MUST_PASS } from '../src/leaderboard/fixtures/word-filter-cases';

/**
 * The online board's only gate is the database: these tests run supabase/schema.sql and the
 * generated supabase/items.sql in PGlite (in-memory Postgres) and call every function as `anon`,
 * the role the browser's public key maps to in Supabase. The clock comes from test-clock.sql,
 * which is never run in production.
 */

const read = (name: string) => readFileSync(new URL(name, import.meta.url), 'utf8');
const schemaSql = read('./schema.sql');
const itemsSql = read('./items.sql');
const clockSql = read('./test-clock.sql');

type Result = {
  ok: boolean;
  reason?: string;
  nickname?: string;
  added?: number;
  points?: number;
  skipped?: number;
};
type Row = { rank: number; nickname: string; class: string | null; points: number };
type Top = {
  ok: boolean;
  reason?: string;
  rows: Row[];
  me: { rank: number | null; nickname: string; points: number } | null;
  weekStart: string;
};
type Item = Record<string, unknown> | unknown;

let db: PGlite;

/** Runs one statement as the browser would: as `anon`, returning column `r`. */
async function asAnon<T>(sql: string, params: unknown[] = []): Promise<T> {
  await db.exec('set role anon');
  try {
    const res = await db.query<{ r: T }>(sql, params);
    return res.rows[0].r;
  } finally {
    await db.exec('reset role');
  }
}

/** Runs a statement as the table owner (the Supabase dashboard), for setup and checks. */
async function asOwner<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
  const res = await db.query<T>(sql, params);
  return res.rows;
}

const tok = (n: number) => n.toString(16).padStart(64, '0');
const join = (token: string | null, nickname: string | null, cls: string | null = null) =>
  asAnon<Result>('select public.board_join($1, $2, $3) as r', [token, nickname, cls]);
const submit = (token: string | null, items: Item[] | unknown, backfill = false) =>
  asAnon<Result>('select public.board_submit($1, $2::jsonb, $3) as r', [token, JSON.stringify(items), backfill]);
const rename = (token: string | null, nickname: string | null, cls: string | null = null) =>
  asAnon<Result>('select public.board_rename($1, $2, $3) as r', [token, nickname, cls]);
const leave = (token: string | null) => asAnon<Result>('select public.board_leave($1) as r', [token]);
const top = (period: string | null, cls: string | null = null, token: string | null = null) =>
  asAnon<Top>('select public.board_top($1, $2, $3) as r', [period, cls, token]);
const clock = (iso: string) => asOwner('select public.board_clock($1::timestamptz)', [iso]);

/**
 * Adds `count` players straight into the table as the owner (no join limits), all created at `at`,
 * numbered from `from` so batches never clash. Used to fill the board up to its caps quickly.
 */
const bulkPlayers = (count: number, at: string, from = 100_000) =>
  asOwner(
    `insert into public.players (token_hash, nickname, nickname_key, created_at)
     select sha256(int8send(g)), 'Bulk ' || g, 'bulk' || g, $3::timestamptz
       from generate_series($1::bigint, $1::bigint + $2::bigint - 1) g`,
    [from, count, at],
  );

const TASK = { kind: 'task', id: 'the-card/write-balance-story' };
const TASK2 = { kind: 'task', id: 'the-why/write-alert-story' };
const QUIZ = { kind: 'quiz', id: 'the-card' };
const EXPERT = { kind: 'expert', id: 'statement' };
const CHALLENGE = { kind: 'challenge', id: 'stub-reason' };
const CASE = { kind: 'case', id: 'open-banking-consent' };

/** A Wednesday afternoon in Toronto, well away from any week edge. */
const WEDNESDAY = '2027-01-13T17:00:00Z';

beforeAll(async () => {
  db = new PGlite();
  // Supabase already has these roles; only the test creates them.
  await db.exec('create role anon nologin; create role authenticated nologin;');
  await db.exec(schemaSql);
  await db.exec(itemsSql);
  await db.exec(clockSql);
});

beforeEach(async () => {
  await db.exec('reset role; truncate public.events, public.players;');
  await db.exec("delete from public.items where item_key like 'challenge:zz-test-%';");
  await clock(WEDNESDAY);
});

describe('the files', () => {
  it('keeps the test clock out of schema.sql and creates no roles there', () => {
    expect(schemaSql).not.toMatch(/board_clock|board_test_clock/);
    expect(schemaSql).not.toMatch(/create\s+role/i);
  });

  it('holds no Supabase project URL or key', () => {
    for (const text of [schemaSql, itemsSql, read('./README.md'), read('./migrations/2026-12-21-launch-hardening.sql')]) {
      expect(text).not.toMatch(/https:\/\/[a-z0-9]{20}\.supabase\.co/);
      expect(text).not.toMatch(/eyJ[A-Za-z0-9_-]{10,}/);
      expect(text).not.toMatch(/sb_(publishable|secret)_[A-Za-z0-9_-]{8,}/);
    }
  });

  it('runs schema.sql and items.sql a second time without error or data loss', async () => {
    expect((await join(tok(1), 'Twice Run')).ok).toBe(true);
    await db.exec(schemaSql);
    await db.exec(itemsSql);
    await db.exec(clockSql);
    await clock(WEDNESDAY);
    expect(await asOwner('select nickname from public.players')).toEqual([{ nickname: 'Twice Run' }]);
  });

  it('adds the prefix and whole_only columns to a word table made by an older schema.sql', async () => {
    await db.exec('alter table public.blocked_words drop column whole_only, drop column prefix;');
    await db.exec(schemaSql);
    await db.exec(itemsSql);
    await db.exec(clockSql);
    await clock(WEDNESDAY);
    const cols = await asOwner<{ column_name: string }>(
      `select column_name from information_schema.columns
        where table_schema = 'public' and table_name = 'blocked_words' order by column_name`,
    );
    expect(cols.map((c) => c.column_name)).toEqual(['prefix', 'reserved', 'whole_only', 'word']);
    expect((await join(tok(1), 'Harshita')).ok).toBe(true);
    expect(await join(tok(2), 'Sh1t')).toEqual({ ok: false, reason: 'nickname-blocked' });
  });
});

describe('tables are closed to the browser', () => {
  const tables = ['players', 'events', 'items', 'blocked_words'];

  it.each(['anon', 'authenticated'])('%s cannot select, insert, update or delete any table', async (role) => {
    for (const t of tables) {
      for (const sql of [
        `select * from public.${t}`,
        `insert into public.${t} default values`,
        `update public.${t} set ${t === 'blocked_words' ? 'word' : t === 'events' ? 'points' : t === 'items' ? 'points' : 'nickname'} = ${t === 'events' || t === 'items' ? '1' : "'x'"}`,
        `delete from public.${t}`,
      ]) {
        await db.exec(`set role ${role}`);
        try {
          await expect(db.query(sql), `${role}: ${sql}`).rejects.toThrow(/permission denied/);
        } finally {
          await db.exec('reset role');
        }
      }
    }
  });

  it('has row-level security on every table and no policies', async () => {
    const rls = await asOwner<{ relname: string; relrowsecurity: boolean }>(
      `select relname, relrowsecurity from pg_class where relnamespace = 'public'::regnamespace and relname = any($1)`,
      [tables],
    );
    expect(rls).toHaveLength(4);
    expect(rls.every((r) => r.relrowsecurity)).toBe(true);
    expect(await asOwner(`select * from pg_policies where schemaname = 'public'`)).toEqual([]);
  });

  it('declares board_top volatile, so the API takes it by POST only and a token never goes in a URL', async () => {
    const [f] = await asOwner<{ provolatile: string }>(
      `select provolatile from pg_proc where oid = 'public.board_top(text, text, text)'::regprocedure`,
    );
    expect(f.provolatile).toBe('v');
  });

  it('names the nickname key constraint as the unique-violation handlers expect', async () => {
    // A clash there means "nickname-taken"; the handlers only run when two calls race, which a
    // single test connection cannot reproduce, so this keeps the name they compare against honest.
    const rows = await asOwner<{ conname: string }>(
      `select conname from pg_constraint where conrelid = 'public.players'::regclass and contype = 'u' order by conname`,
    );
    expect(rows.map((r) => r.conname)).toEqual(['players_nickname_key_key', 'players_token_hash_key']);
  });

  it('makes every board function security definer with a fixed search path', async () => {
    const fns = await asOwner<{ proname: string; prosecdef: boolean; proconfig: string[] | null }>(
      `select proname, prosecdef, proconfig from pg_proc
        where pronamespace = 'public'::regnamespace and proname like 'board\\_%' and proname <> 'board_clock'`,
    );
    expect(fns.length).toBeGreaterThanOrEqual(5);
    for (const f of fns) {
      expect(f.prosecdef, f.proname).toBe(true);
      expect(f.proconfig, f.proname).toContain('search_path=public, pg_temp');
    }
  });

  it('lets the browser run only the five board functions', async () => {
    const callable = await asOwner<{ proname: string }>(
      `select proname from pg_proc
        where pronamespace = 'public'::regnamespace and proname like 'board\\_%'
          and has_function_privilege('anon', oid, 'execute')
        order by proname`,
    );
    expect(callable.map((f) => f.proname)).toEqual(['board_join', 'board_leave', 'board_rename', 'board_submit', 'board_top']);
    await db.exec('set role anon');
    try {
      await expect(db.query('select public.board_now()')).rejects.toThrow(/permission denied/);
      await expect(db.query("select public.board_clock(now())")).rejects.toThrow(/permission denied/);
      await expect(db.query("select public.board_key('x')")).rejects.toThrow(/permission denied/);
    } finally {
      await db.exec('reset role');
    }
  });
});

describe('items allow-list', () => {
  it('matches a fresh generation from content/', () => {
    expect(itemsSql === buildItemsSql(), 'Board items are out of date. Run npm run board:items.').toBe(true);
  });

  it('gives each kind the same points as XP in the game', async () => {
    expect(BOARD_POINTS).toEqual(XP);
    expect([...BOARD_KINDS].sort()).toEqual(Object.keys(XP).sort());
    const kinds = await asOwner<{ kind: string; points: number }>(
      'select distinct kind, points from public.items order by kind',
    );
    expect(Object.fromEntries(kinds.map((k) => [k.kind, k.points]))).toEqual(XP);
  });

  it('loads the blocked words and reserved names from content/board-words.json', async () => {
    const rows = await asOwner<{ word: string; reserved: boolean; prefix: boolean; whole_only: boolean }>(
      'select word, reserved, prefix, whole_only from public.blocked_words order by word',
    );
    expect(rows).toEqual(boardWords());
    expect(rows.filter((r) => r.reserved).map((r) => r.word)).toEqual(
      expect.arrayContaining(['admin', 'moderator', 'abhinav', 'iiba', 'babok', 'anthropic', 'null', 'undefined']),
    );
    // Claude is a common real first name, so it is not reserved.
    expect(rows.map((r) => r.word)).not.toContain('claude');
    expect(rows.filter((r) => r.prefix).map((r) => r.word)).toEqual(['abhinav', 'admin', 'iiba', 'moderator']);
    expect(rows.filter((r) => r.whole_only).map((r) => r.word)).toEqual(expect.arrayContaining(['cock', 'dick', 'shit']));
    expect(rows.filter((r) => !r.reserved && !r.whole_only).map((r) => r.word)).toEqual(expect.arrayContaining(['fuck']));
  });

  it('holds every finished item content/ can produce, keyed as kind:id', async () => {
    const expected = contentItems().map((i) => i.key).sort();
    const rows = await asOwner<{ item_key: string }>('select item_key from public.items order by item_key');
    expect(rows.map((r) => r.item_key)).toEqual(expected);
    for (const item of [TASK, QUIZ, EXPERT, CHALLENGE, CASE]) {
      expect(expected).toContain(itemKey(item.kind, item.id));
    }
    expect(itemKey('task', 'the-card/write-balance-story')).toBe('task:the-card/write-balance-story');
  });
});

describe('board_join', () => {
  it('joins, trims the nickname, upper-cases the class and stores only a hash of the token', async () => {
    expect(await join(tok(1), '  Sam Lee ', 'yorkville-w27')).toEqual({ ok: true, nickname: 'Sam Lee' });
    const [p] = await asOwner<Record<string, unknown>>(
      `select nickname, nickname_key, class_code,
              token_hash = sha256(decode($1, 'hex')) as hashed, created_at = $2::timestamptz as stamped
         from public.players`,
      [tok(1), WEDNESDAY],
    );
    expect(p).toEqual({ nickname: 'Sam Lee', nickname_key: 'samlee', class_code: 'YORKVILLE-W27', hashed: true, stamped: true });
    const dump = JSON.stringify(await asOwner('select * from public.players'));
    expect(dump).not.toContain(tok(1));
  });

  it.each([null, '', 'xyz', 'g'.repeat(64), '0'.repeat(63), '0'.repeat(65), `${'0'.repeat(63)}\n`])(
    'rejects the malformed token %j',
    async (token) => {
      expect(await join(token, 'Good Name')).toEqual({ ok: false, reason: 'token' });
    },
  );

  it.each([null, 'ab', 'x'.repeat(21), 'bad!name', 'Zoë Smith', 'a_b', '--- ---', 'tab\there'])(
    'rejects the badly formed nickname %j',
    async (nickname) => {
      expect(await join(tok(2), nickname)).toEqual({ ok: false, reason: 'nickname-format' });
    },
  );

  it.each(['Sh1t', 'f_u_c_k', 'ad-min', 'ADMIN', 'Abh1nav', 'fag', 'ANTHROPIC', 'Babok', 'Null', 'wh0re-house'])(
    'blocks the nickname %j',
    async (nickname) => {
      expect(await join(tok(3), nickname)).toEqual({ ok: false, reason: 'nickname-blocked' });
    },
  );

  it.each(['Abhinav K', 'AbhinavK', 'Admin1', 'Moderator 2', 'IIBA Fan'])(
    'blocks the nickname %j, which starts with a name reserved as a prefix',
    async (nickname) => {
      expect(await join(tok(3), nickname)).toEqual({ ok: false, reason: 'nickname-blocked' });
    },
  );

  it.each(['AbhlnavKarir', 'Admln', 'lIBA', 'Adrnin', 'Abhlnav K', 'NuIl', 'Rnoderator', 'Systern', 'Aclmin', 'Aclministrator'])(
    'blocks the nickname %j, which imitates a reserved name with look-alike letters (L4)',
    async (nickname) => {
      expect(await join(tok(3), nickname)).toEqual({ ok: false, reason: 'nickname-blocked' });
    },
  );

  it.each(['Ilya', 'Carl', 'Arnav', 'Kirill', 'Vivek', 'Lily', 'Vivian', 'Bernard', 'Sylvia', 'Clara', 'Claude', 'Claude Fan'])(
    'allows the real name %j: the look-alike letters count only against reserved names (L4)',
    async (nickname) => {
      expect((await join(tok(4), nickname)).ok).toBe(true);
    },
  );

  it.each(['Classy Sam', 'Badminton', 'Grasshopper', 'Sam 1', 'Claude Fan', 'Claude', 'Claude Tremblay', 'Staff Room', 'Harshita', 'Peacock', 'Analyst Priya'])('allows the ordinary nickname %j', async (nickname) => {
    expect((await join(tok(4), nickname)).ok).toBe(true);
  });

  it('refuses a nickname that differs only in case, spaces, dashes or look-alikes', async () => {
    expect((await join(tok(1), 'Sam Lee')).ok).toBe(true);
    for (const nickname of ['sam_lee', 'SAM-LEE', 'SamLee', '5am Lee']) {
      expect(await join(tok(2), nickname), nickname).toEqual({ ok: false, reason: 'nickname-taken' });
    }
  });

  it.each(['ab', 'bad class', 'x'.repeat(25), 'CLASS_1', 'ÉCOLE-1'])('rejects the class code %j', async (cls) => {
    expect(await join(tok(5), 'Good Name', cls)).toEqual({ ok: false, reason: 'class-format' });
  });

  it('treats an empty class code as no class and blocks an abusive one', async () => {
    expect((await join(tok(5), 'Good Name', '  ')).ok).toBe(true);
    expect(await asOwner('select class_code from public.players')).toEqual([{ class_code: null }]);
    expect(await join(tok(6), 'Other Name', 'FUCK-CLASS')).toEqual({ ok: false, reason: 'class-blocked' });
    expect(await join(tok(6), 'Other Name', 'SHIT')).toEqual({ ok: false, reason: 'class-blocked' });
    expect((await join(tok(6), 'Other Name', 'PEACOCK-1')).ok).toBe(true);
  });

  it('refuses a second join with the same token', async () => {
    expect((await join(tok(1), 'First Name')).ok).toBe(true);
    expect(await join(tok(1), 'Second Name')).toEqual({ ok: false, reason: 'already-joined' });
  });

  it('recognises its own committed join before the word list, so a re-send after a list change is already-joined', async () => {
    expect((await join(tok(1), 'Zebrafan Lee', 'ZEBRA-CLASS')).ok).toBe(true);
    await asOwner("insert into public.blocked_words (word, reserved, prefix) values ('zebra', false, false)");
    try {
      // A new player with that name is now refused, but the lost-reply re-send is recognised.
      expect(await join(tok(2), 'Zebrafan Two')).toEqual({ ok: false, reason: 'nickname-blocked' });
      expect(await join(tok(1), 'Zebrafan Lee', 'ZEBRA-CLASS')).toEqual({ ok: false, reason: 'already-joined' });
      // The token check still comes first.
      expect(await join('nope', 'Zebrafan Lee')).toEqual({ ok: false, reason: 'token' });
    } finally {
      await asOwner("delete from public.blocked_words where word = 'zebra'");
    }
  });

  it('lets 30 players join in a minute, turns the 31st away as busy, and opens again a minute later', async () => {
    for (let i = 1; i <= 30; i++) {
      expect((await join(tok(i), `Player ${i}`)).ok, `join ${i}`).toBe(true);
    }
    expect(await join(tok(31), 'Player 31')).toEqual({ ok: false, reason: 'busy' });
    await clock('2027-01-13T17:01:01Z');
    expect((await join(tok(31), 'Player 31')).ok).toBe(true);
  });

  it('takes at most 300 new players in any 24 hours, then turns joins away as busy until the window moves', async () => {
    // 299 joined an hour ago, spread out by the owner so the 30-a-minute limit is not what stops them.
    await bulkPlayers(299, '2027-01-13T16:00:00Z');
    expect((await join(tok(1), 'Player 300')).ok).toBe(true);
    expect(await join(tok(2), 'Player 301')).toEqual({ ok: false, reason: 'busy' });
    // Just under a day after the batch it is still busy; just after, the batch has left the window.
    await clock('2027-01-14T15:59:59Z');
    expect(await join(tok(2), 'Player 301')).toEqual({ ok: false, reason: 'busy' });
    await clock('2027-01-14T16:00:01Z');
    expect((await join(tok(2), 'Player 301')).ok).toBe(true);
    // A re-send of a join that committed still reads as already-joined, not busy.
    await bulkPlayers(300, '2027-01-14T16:00:00Z', 200_000);
    expect(await join(tok(2), 'Player 301')).toEqual({ ok: false, reason: 'already-joined' });
  });

  it('takes at most 5,000 players in all, then turns joins away as busy until some leave', async () => {
    await bulkPlayers(4999, '2026-06-01T12:00:00Z');
    expect((await join(tok(1), 'Player 5000')).ok).toBe(true);
    expect(await join(tok(2), 'Player 5001')).toEqual({ ok: false, reason: 'busy' });
    expect(await leave(tok(1))).toEqual({ ok: true });
    expect((await join(tok(2), 'Player 5001')).ok).toBe(true);
  });

  it('counts recent joins through the players_created_idx index on created_at', async () => {
    const [idx] = await asOwner<{ def: string }>(
      `select pg_get_indexdef(indexrelid) as def from pg_index where indexrelid = 'public.players_created_idx'::regclass`,
    );
    expect(idx.def).toMatch(/ON public\.players USING btree \(created_at\)/);
  });

  it('never runs SQL from a nickname or class: it is rejected by format or stored as plain text', async () => {
    for (const nickname of ["Robert'); drop table public.players;--", "x' or '1'='1", 'a; delete from events']) {
      expect(await join(tok(7), nickname), nickname).toEqual({ ok: false, reason: 'nickname-format' });
    }
    expect(await join(tok(7), 'Good Name', "A'; DROP TABLE x;--")).toEqual({ ok: false, reason: 'class-format' });
    expect(await join(tok(7), 'drop table players')).toEqual({ ok: true, nickname: 'drop table players' });
    expect(await asOwner('select nickname from public.players')).toEqual([{ nickname: 'drop table players' }]);
  });
});

describe('board_submit', () => {
  beforeEach(async () => {
    expect((await join(tok(1), 'Player One')).ok).toBe(true);
  });

  it('takes the points from the allow-list and ignores any points the browser sends', async () => {
    expect(await submit(tok(1), [{ ...TASK, points: 9999 }, QUIZ, EXPERT, CHALLENGE, CASE])).toEqual({
      ok: true,
      added: 5,
      points: 20 + 30 + 10 + 15 + 40,
      skipped: 0,
    });
    expect((await top('all')).rows).toEqual([{ rank: 1, nickname: 'Player One', class: null, points: 115 }]);
  });

  it('counts each item once, across calls and within one call', async () => {
    expect(await submit(tok(1), [TASK, TASK, { ...TASK }])).toEqual({ ok: true, added: 1, points: 20, skipped: 2 });
    expect(await submit(tok(1), [TASK])).toEqual({ ok: true, added: 0, points: 0, skipped: 1 });
    expect((await top('all')).rows[0].points).toBe(20);
  });

  it('skips an item whose id is longer than 120 characters, even when it is on the allow-list', async () => {
    const long = `zz-test-${'x'.repeat(113)}`;
    const ok = `zz-test-${'y'.repeat(112)}`;
    expect([long.length, ok.length]).toEqual([121, 120]);
    await db.exec(`insert into public.items (item_key, kind, points) values
      ('challenge:${long}', 'challenge', 15), ('challenge:${ok}', 'challenge', 15)`);
    expect(
      await submit(tok(1), [
        { kind: 'challenge', id: long },
        { kind: 'challenge', id: ok },
      ]),
    ).toEqual({ ok: true, added: 1, points: 15, skipped: 1 });
  });

  it('skips unknown and malformed items silently', async () => {
    const junk = [
      { kind: 'task', id: 'nope' },
      { kind: 'bonus', id: 'x' },
      { kind: 'quiz', id: 'the-card/write-balance-story' },
      { kind: 'task:the-card', id: 'write-balance-story' },
      { kind: 'quiz', id: 7 },
      { kind: 'quiz' },
      { id: 'the-card' },
      5,
      'quiz:the-card',
      null,
      [QUIZ],
    ];
    expect(await submit(tok(1), junk)).toEqual({ ok: true, added: 0, points: 0, skipped: junk.length });
  });

  it('takes 200 items in one call and rejects 201', async () => {
    const many = (n: number) => Array.from({ length: n }, (_, i) => ({ kind: 'task', id: `nope-${i}` }));
    expect(await submit(tok(1), many(200))).toEqual({ ok: true, added: 0, points: 0, skipped: 200 });
    expect(await submit(tok(1), many(201))).toEqual({ ok: false, reason: 'too-many' });
  });

  it.each([null, {}, 'items', 5])('rejects items that are not a list: %j', async (items) => {
    expect(await submit(tok(1), items)).toEqual({ ok: false, reason: 'items' });
  });

  it('rejects a malformed token and a token nobody joined with', async () => {
    expect(await submit('nope', [TASK])).toEqual({ ok: false, reason: 'token' });
    expect(await submit(tok(99), [TASK])).toEqual({ ok: false, reason: 'not-joined' });
  });

  it('gains nothing from a 10,000-event burst beyond finishing every item once', async () => {
    const all = contentItems();
    const burst = Array.from({ length: 200 }, (_, i) => {
      const item = all[i % all.length];
      return { kind: item.kind, id: item.id, points: 1000 };
    });
    for (let call = 0; call < 50; call++) await submit(tok(1), burst);
    const most = all.reduce((sum, i) => sum + i.points, 0);
    expect((await top('all')).rows[0].points).toBe(most);
    expect(await asOwner('select count(*)::int as n from public.events')).toEqual([{ n: all.length }]);
  });

  it("never lets one player's token change another player", async () => {
    await join(tok(2), 'Player Two', 'CLASS-B');
    await submit(tok(2), [QUIZ]);
    await submit(tok(1), [TASK]);
    await rename(tok(1), 'Renamed One');
    await leave(tok(1));
    expect((await top('all', null, tok(2))).rows).toEqual([{ rank: 1, nickname: 'Player Two', class: 'CLASS-B', points: 30 }]);
  });

  describe('rate limit', () => {
    beforeEach(async () => {
      // Real content has fewer than 61 items, so extra allow-list items stand in for a long play session.
      await db.exec(`insert into public.items (item_key, kind, points)
        select 'challenge:zz-test-' || g, 'challenge', 15 from generate_series(1, 80) g`);
    });
    const test = (from: number, to: number) =>
      Array.from({ length: to - from + 1 }, (_, i) => ({ kind: 'challenge', id: `zz-test-${from + i}` }));

    it('allows 60 item events in 10 minutes and refuses the 61st until the window moves', async () => {
      expect((await submit(tok(1), test(1, 30))).added).toBe(30);
      await clock('2027-01-13T17:05:00Z');
      expect((await submit(tok(1), test(31, 60))).added).toBe(30);
      expect(await submit(tok(1), test(61, 61))).toEqual({ ok: false, reason: 'slow-down' });
      expect((await top('all')).rows[0].points).toBe(60 * 15);
      await clock('2027-01-13T17:10:01Z');
      expect((await submit(tok(1), test(61, 61))).added).toBe(1);
    });

    it('refuses a single call that would pass the limit and adds none of it', async () => {
      expect(await submit(tok(1), test(1, 61))).toEqual({ ok: false, reason: 'slow-down' });
      expect(await asOwner('select count(*)::int as n from public.events')).toEqual([{ n: 0 }]);
    });

    it('does not count repeats or unknown items toward the limit', async () => {
      expect((await submit(tok(1), test(1, 60))).added).toBe(60);
      expect(await submit(tok(1), [...test(1, 60), { kind: 'task', id: 'nope' }])).toMatchObject({ ok: true, added: 0 });
    });

    it('lets a backfill past the limit through, since it never counts toward the week', async () => {
      expect((await submit(tok(1), test(1, 80), true)).added).toBe(80);
      expect((await submit(tok(1), [TASK])).added).toBe(1);
    });
  });
});

describe('board_top', () => {
  it('rejects an unknown period and a badly formed class code', async () => {
    expect(await top('month')).toEqual({ ok: false, reason: 'period' });
    expect(await top(null)).toEqual({ ok: false, reason: 'period' });
    expect(await top('all', 'bad class')).toEqual({ ok: false, reason: 'class-format' });
  });

  it('returns only rank, nickname, class and points, with the week start in Toronto', async () => {
    await join(tok(1), 'Player One', 'CLASS-A');
    await submit(tok(1), [TASK]);
    const board = await top('week');
    expect(board).toEqual({
      ok: true,
      rows: [{ rank: 1, nickname: 'Player One', class: 'CLASS-A', points: 20 }],
      me: null,
      weekStart: '2027-01-11',
    });
  });

  it('separates the week from all time, leaving backfilled items out of the week', async () => {
    await join(tok(1), 'Late Joiner');
    await join(tok(2), 'Steady Player');
    // Late Joiner brings three finished levels' worth of items from before joining.
    expect((await submit(tok(1), [TASK, TASK2, QUIZ, EXPERT, CASE], true)).added).toBe(5);
    await submit(tok(2), [TASK]);
    expect((await top('week')).rows).toEqual([{ rank: 1, nickname: 'Steady Player', class: null, points: 20 }]);
    expect((await top('all')).rows.map((r) => [r.nickname, r.points])).toEqual([
      ['Late Joiner', 120],
      ['Steady Player', 20],
    ]);
    // An item finished after joining counts toward both.
    await submit(tok(1), [CHALLENGE]);
    expect((await top('week')).rows.map((r) => [r.nickname, r.points])).toEqual([
      ['Steady Player', 20],
      ['Late Joiner', 15],
    ]);
    expect((await top('all')).rows[0]).toEqual({ rank: 1, nickname: 'Late Joiner', class: null, points: 135 });
  });

  it('filters by class code, given in any case', async () => {
    await join(tok(1), 'In Class', 'yorkville-w27');
    await join(tok(2), 'Elsewhere', 'OTHER-1');
    await join(tok(3), 'No Class');
    for (const t of [1, 2, 3]) await submit(tok(t), [TASK]);
    for (const period of ['week', 'all']) {
      expect((await top(period, 'Yorkville-W27')).rows).toEqual([
        { rank: 1, nickname: 'In Class', class: 'YORKVILLE-W27', points: 20 },
      ]);
      expect((await top(period)).rows).toHaveLength(3);
    }
  });

  it('gives ties the same rank and lists the one who got there first first', async () => {
    await join(tok(1), 'Early Bird');
    await join(tok(2), 'Late Bird');
    await join(tok(3), 'Top Bird');
    await join(tok(4), 'Low Bird');
    await submit(tok(1), [TASK]);
    await clock('2027-01-13T17:01:00Z');
    await submit(tok(2), [TASK]);
    await submit(tok(3), [TASK, QUIZ]);
    await submit(tok(4), [CHALLENGE]);
    // Standard competition ranking: the shared second place is followed by fourth, not third.
    expect((await top('week')).rows).toEqual([
      { rank: 1, nickname: 'Top Bird', class: null, points: 50 },
      { rank: 2, nickname: 'Early Bird', class: null, points: 20 },
      { rank: 2, nickname: 'Late Bird', class: null, points: 20 },
      { rank: 4, nickname: 'Low Bird', class: null, points: 15 },
    ]);
  });

  it('leaves hidden players out of the rows and the ranks, on every board (L1)', async () => {
    await join(tok(1), 'Top Spammer', 'CLASS-A');
    await join(tok(2), 'Real Learner', 'CLASS-A');
    await join(tok(3), 'Second Learner', 'CLASS-A');
    await submit(tok(1), [TASK, QUIZ, CASE]);
    await submit(tok(2), [TASK, QUIZ]);
    await submit(tok(3), [TASK]);
    await asOwner("update public.players set hidden = true where nickname = 'Top Spammer'");
    for (const period of ['week', 'all']) {
      for (const cls of [null, 'CLASS-A']) {
        expect((await top(period, cls)).rows, `${period} ${cls}`).toEqual([
          { rank: 1, nickname: 'Real Learner', class: 'CLASS-A', points: 50 },
          { rank: 2, nickname: 'Second Learner', class: 'CLASS-A', points: 20 },
        ]);
      }
    }
    expect((await top('all', null, tok(3))).me).toEqual({ rank: 2, nickname: 'Second Learner', points: 20 });
  });

  it('gives a hidden player no me row, as if they were not on this board, but keeps taking their items (L1)', async () => {
    await join(tok(1), 'Hidden One');
    await asOwner("update public.players set hidden = true where nickname = 'Hidden One'");
    expect((await submit(tok(1), [TASK])).added).toBe(1);
    const board = await top('all', null, tok(1));
    expect(board.rows).toEqual([]);
    expect(board.me).toBeNull();
    // Hiding is the owner's to undo, and the points come back with the player.
    await asOwner("update public.players set hidden = false where nickname = 'Hidden One'");
    expect((await top('all', null, tok(1))).me).toEqual({ rank: 1, nickname: 'Hidden One', points: 20 });
  });

  it('keeps a hidden player\'s nickname taken', async () => {
    await join(tok(1), 'Hidden One');
    await asOwner("update public.players set hidden = true where nickname = 'Hidden One'");
    expect(await join(tok(2), 'hidden-one')).toEqual({ ok: false, reason: 'nickname-taken' });
  });

  it('starts every player visible, and board_top never returns the hidden flag', async () => {
    await join(tok(1), 'Plain Player');
    expect(await asOwner('select hidden from public.players')).toEqual([{ hidden: false }]);
    const board = await top('all', null, tok(1));
    expect(JSON.stringify(board)).not.toContain('hidden');
  });

  it('ranks a player below 50 tied players 51st, so their place stays truthful', async () => {
    for (let i = 1; i <= 51; i++) {
      // Batches an hour apart keep the join limit of 30 a minute out of the way.
      await clock(`2027-01-13T1${Math.floor(i / 30)}:00:${String(i % 60).padStart(2, '0')}Z`);
      expect((await join(tok(i), `Player ${i}`)).ok, `join ${i}`).toBe(true);
      expect((await submit(tok(i), [i <= 50 ? TASK : CHALLENGE])).added, `submit ${i}`).toBe(1);
    }
    const board = await top('week', null, tok(51));
    expect(board.rows).toHaveLength(50);
    expect(board.rows.every((r) => r.rank === 1)).toBe(true);
    expect(board.me).toEqual({ rank: 51, nickname: 'Player 51', points: 15 });
  });

  it('lists the top 50 and gives the learner their own place below it', async () => {
    await db.exec(`insert into public.items (item_key, kind, points)
      select 'challenge:zz-test-' || g, 'challenge', 15 from generate_series(1, 55) g`);
    for (let i = 1; i <= 55; i++) {
      // In two batches an hour apart, so the join limit of 30 a minute is never reached.
      await clock(`2027-01-13T1${Math.floor(i / 30)}:00:${String(i % 60).padStart(2, '0')}Z`);
      expect((await join(tok(i), `Player ${i}`)).ok, `join ${i}`).toBe(true);
      // Player i reaches 15 * i points.
      const items = Array.from({ length: i }, (_, k) => ({ kind: 'challenge', id: `zz-test-${k + 1}` }));
      expect((await submit(tok(i), items, true)).added).toBe(i);
    }
    const board = await top('all', null, tok(3));
    expect(board.rows).toHaveLength(50);
    expect(board.rows[0]).toEqual({ rank: 1, nickname: 'Player 55', class: null, points: 825 });
    expect(board.rows[49].rank).toBe(50);
    expect(board.me).toEqual({ rank: 53, nickname: 'Player 3', points: 45 });
  });

  it('gives me only for a token that matches a player, with no rank before any points', async () => {
    await join(tok(1), 'Player One', 'CLASS-A');
    await join(tok(2), 'Player Two');
    await submit(tok(2), [TASK]);
    expect((await top('week', null, tok(1))).me).toEqual({ rank: null, nickname: 'Player One', points: 0 });
    expect((await top('week', null, tok(2))).me).toEqual({ rank: 1, nickname: 'Player Two', points: 20 });
    expect((await top('week', null, tok(99))).me).toBeNull();
    expect((await top('week', null, 'not a token')).me).toBeNull();
    // A class board leaves out a learner who is not in that class.
    expect((await top('week', 'CLASS-A', tok(2))).me).toBeNull();
    expect((await top('week', 'CLASS-A', tok(1))).me).toEqual({ rank: null, nickname: 'Player One', points: 0 });
  });
});

describe('week boundary in Toronto', () => {
  // Sunday 23:59 and Monday 00:01 Toronto time, as UTC, for a plain week and both daylight-saving weeks.
  it.each([
    ['January (standard time)', '2027-01-18T04:59:00Z', '2027-01-18T05:01:00Z', '2027-01-11', '2027-01-18'],
    ['March week of the spring change', '2027-03-15T03:59:00Z', '2027-03-15T04:01:00Z', '2027-03-08', '2027-03-15'],
    ['into the March week', '2027-03-08T04:59:00Z', '2027-03-08T05:01:00Z', '2027-03-01', '2027-03-08'],
    ['November week of the fall change', '2027-11-08T04:59:00Z', '2027-11-08T05:01:00Z', '2027-11-01', '2027-11-08'],
    ['into the November week', '2027-11-01T03:59:00Z', '2027-11-01T04:01:00Z', '2027-10-25', '2027-11-01'],
  ])('%s: Sunday 23:59 and Monday 00:01 land in different weeks', async (_name, sunday, monday, weekBefore, weekAfter) => {
    await clock(sunday);
    await join(tok(1), 'Night Owl');
    await submit(tok(1), [TASK]);
    const before = await top('week');
    expect(before.weekStart).toBe(weekBefore);
    expect(before.rows).toEqual([{ rank: 1, nickname: 'Night Owl', class: null, points: 20 }]);

    await clock(monday);
    const fresh = await top('week');
    expect(fresh.weekStart).toBe(weekAfter);
    expect(fresh.rows).toEqual([]);
    await submit(tok(1), [QUIZ]);
    expect((await top('week')).rows).toEqual([{ rank: 1, nickname: 'Night Owl', class: null, points: 30 }]);
    expect((await top('all')).rows[0].points).toBe(50);
  });
});

describe('board_rename', () => {
  beforeEach(async () => {
    await join(tok(1), 'Player One', 'CLASS-A');
    await join(tok(2), 'Player Two');
  });

  it('changes the nickname and class, and clears the class when none is given', async () => {
    expect(await rename(tok(1), 'New Name', 'class-b')).toEqual({ ok: true, nickname: 'New Name' });
    expect(await rename(tok(1), 'New Name')).toEqual({ ok: true, nickname: 'New Name' });
    expect(await asOwner('select nickname, class_code from public.players where nickname_key = $1', ['newname'])).toEqual([
      { nickname: 'New Name', class_code: null },
    ]);
  });

  it('keeps the points with the player', async () => {
    await submit(tok(1), [TASK]);
    await rename(tok(1), 'New Name');
    expect((await top('all')).rows).toEqual([{ rank: 1, nickname: 'New Name', class: null, points: 20 }]);
  });

  it('gives the same reasons as joining', async () => {
    expect(await rename(tok(1), 'player_two')).toEqual({ ok: false, reason: 'nickname-taken' });
    expect(await rename(tok(1), 'ab')).toEqual({ ok: false, reason: 'nickname-format' });
    expect(await rename(tok(1), 'Moderator')).toEqual({ ok: false, reason: 'nickname-blocked' });
    expect(await rename(tok(1), 'Fine Name', 'no spaces')).toEqual({ ok: false, reason: 'class-format' });
    expect(await rename('nope', 'Fine Name')).toEqual({ ok: false, reason: 'token' });
    expect(await rename(tok(99), 'Fine Name')).toEqual({ ok: false, reason: 'not-joined' });
  });

  it('lets a player change the case of their own nickname', async () => {
    expect(await rename(tok(1), 'PLAYER ONE', 'CLASS-A')).toEqual({ ok: true, nickname: 'PLAYER ONE' });
  });

  it('allows 3 renames a day, then asks to slow down until a day has passed', async () => {
    for (const name of ['Name One', 'Name Two', 'Name Three']) {
      expect((await rename(tok(1), name)).ok, name).toBe(true);
    }
    expect(await rename(tok(1), 'Name Four')).toEqual({ ok: false, reason: 'slow-down' });
    await clock('2027-01-14T17:00:01Z');
    expect(await rename(tok(1), 'Name Four')).toEqual({ ok: true, nickname: 'Name Four' });
  });
});

describe('board_leave', () => {
  it('deletes the player and every event, leaving other players alone', async () => {
    await join(tok(1), 'Leaving Soon');
    await join(tok(2), 'Staying Put');
    await submit(tok(1), [TASK, QUIZ]);
    await submit(tok(2), [TASK]);
    expect(await leave(tok(1))).toEqual({ ok: true });
    expect(await asOwner('select nickname from public.players')).toEqual([{ nickname: 'Staying Put' }]);
    expect(await asOwner('select count(*)::int as n from public.events')).toEqual([{ n: 1 }]);
    for (const period of ['week', 'all']) {
      expect((await top(period)).rows.map((r) => r.nickname)).toEqual(['Staying Put']);
    }
  });

  it('is safe to repeat, rejects a malformed token, and joining again starts fresh', async () => {
    await join(tok(1), 'Coming Back');
    await submit(tok(1), [TASK]);
    expect(await leave(tok(1))).toEqual({ ok: true });
    expect(await leave(tok(1))).toEqual({ ok: true });
    expect(await leave('nope')).toEqual({ ok: false, reason: 'token' });
    expect((await join(tok(1), 'Coming Back')).ok).toBe(true);
    expect((await top('all', null, tok(1))).me).toEqual({ rank: null, nickname: 'Coming Back', points: 0 });
  });
});

describe('the nickname rules in scripts/board-keys.mjs and src/leaderboard/nickname.ts match the database', () => {
  const samples = [
    ...MUST_PASS, ...MUST_BLOCK, 'Sh1t Lord', 'Scunthorpe', 'Pen1s', 'Dick', 'Cum', 'fag',
    'Sam Lee', 'SAM_LEE', 's-a-m 1 3 4 5 7', 'H4ck3r_007', 'Ab', '  Padded  ', 'Zoë Smith', 'bad!name', 'a b',
    'Sh1t Lord', 'ad-min', 'Admin Fan', 'Abhinav K', 'AbhinavK', 'Admin1', 'Badminton', 'iiba-pro', 'fag', 'Classy Sam', 'x'.repeat(21), 'Moderator', 'Abhinav Karir', '',
    '\tTabbed', 'Trailing \n', '@$ sm1th', 'NULL',
    'Mod', 'Moderat0r X', 'Undefined', 'C1aude', 'a-_', '5am Lee', 'Cocktail', 'Peacock Fan', 'Mr. Smith', 'Ann\u00a0Lee',
    'AbhlnavKarir', 'Admln', 'lIBA', 'Liba', 'Adrnin', 'NuIl', 'Rnod', 'Ilya', 'Carl', 'Arnav', 'Kirill', 'Vivek', 'Vvv Admin',
    'Aclmin', 'Clara', 'Claude', 'Cclmin', 'Acll',
  ];
  const classes = ['yorkville-w27', ' Class-A ', 'ab', 'CLASS_1', 'École-1', 'SH1T-CLASS', 'SHIT', 'FUCK-1', 'PEACOCK', 'FAG', '', '   ', 'x'.repeat(25), 'admin-class', 'MOD', '\tCLASS'];

  it.each(samples)('normalises and checks %j the same way', async (s) => {
    const [row] = await asOwner<{ key: string; strict: string; check: string }>(
      'select public.board_key($1) as key, public.board_strict_key(public.board_key($1)) as strict, public.board_check_nickname($1) as check',
      [s],
    );
    expect(normaliseNickname(s)).toBe(row.key);
    expect(strictKey(row.key)).toBe(row.strict);
    expect(browser.strictKey(row.key)).toBe(row.strict);
    expect(checkNickname(s)).toBe(row.check);
    expect(browser.normaliseNickname(s)).toBe(row.key);
    expect(browser.checkNickname(s)).toBe(row.check);
  });

  it('checks every first name in the fixture the same way, and lets each one through', async () => {
    const rows = await asOwner<{ name: string; check: string }>(
      'select n as name, public.board_check_nickname(n) as check from unnest($1::text[]) as n',
      [FIRST_NAMES],
    );
    expect(rows).toHaveLength(FIRST_NAMES.length);
    const differ = rows.filter((r) => r.check !== checkNickname(r.name) || r.check !== browser.checkNickname(r.name));
    expect(differ).toEqual([]);
    const exact = new Set(
      (await asOwner<{ word: string }>("select word from public.blocked_words where not prefix")).map((r) => r.word),
    );
    const refused = rows.filter((r) => r.check !== 'ok').map((r) => r.name);
    // Only exact words, reserved prefixes, and (L4) reserved names under the stricter look-alike key.
    const reservedLookAlike = (n: string) => {
      const s = strictKey(normaliseNickname(n));
      return [...exact].some((w) => strictKey(w) === s) || /^(abhinav|admin|iiba|moderator)/.test(s);
    };
    expect(refused.filter((n) => !exact.has(normaliseNickname(n)) && !/^(abhinav|admin|iiba|moderator)/.test(normaliseNickname(n)) && !reservedLookAlike(n))).toEqual([]);
    // The one name in the list that the stricter key costs: Liba reads as lIBA, which is the same key.
    expect(refused.filter((n) => !exact.has(normaliseNickname(n)) && !/^(abhinav|admin|iiba|moderator)/.test(normaliseNickname(n)))).toEqual(['Liba']);
  });

  it.each(classes)('normalises and checks the class code %j the same way', async (s) => {
    const [row] = await asOwner<{ cls: string | null; check: string }>(
      'select public.board_class($1) as cls, public.board_check_class($1) as check',
      [s],
    );
    expect(normaliseClass(s)).toBe(row.cls);
    expect(checkClass(s)).toBe(row.check);
    expect(browser.normaliseClass(s)).toBe(row.cls);
    expect(browser.checkClass(s)).toBe(row.check);
  });
});

describe('the moderation snippets in README.md', () => {
  const readme = read('./README.md');
  const section = readme.slice(readme.indexOf('### Moderation'), readme.indexOf('### Known limits'));
  const snippets = [...section.matchAll(/```sql\n([\s\S]*?)```/g)].map((m) => m[1]);

  it('has a hide snippet and a burst delete snippet', () => {
    expect(snippets).toHaveLength(2);
  });

  it('hides one player by nickname, leaving the rest on the board', async () => {
    await join(tok(1), 'Lol Bot 01');
    await join(tok(2), 'Real Learner');
    for (const t of [1, 2]) await submit(tok(t), [TASK]);
    await db.exec(snippets[0]);
    expect((await top('all')).rows.map((r) => r.nickname)).toEqual(['Real Learner']);
    expect(await asOwner('select nickname from public.players where hidden')).toEqual([{ nickname: 'Lol Bot 01' }]);
  });

  it('deletes a burst of players by when they joined, with their events', async () => {
    await clock('2027-01-13T16:59:00Z');
    await join(tok(1), 'Before Burst');
    await clock('2027-01-13T17:10:00Z');
    for (let i = 2; i <= 6; i++) {
      await join(tok(i), `Burst Bot ${i}`);
      await submit(tok(i), [TASK, QUIZ], true);
    }
    await clock('2027-01-13T17:31:00Z');
    await join(tok(7), 'After Burst');
    const [count] = (await db.query<{ count: number }>(snippets[1].split(';')[0])).rows;
    expect(Number(count.count)).toBe(5);
    await db.exec(snippets[1]);
    expect((await asOwner<{ nickname: string }>('select nickname from public.players order by nickname')).map((r) => r.nickname)).toEqual([
      'After Burst',
      'Before Burst',
    ]);
    expect(await asOwner('select count(*)::int as n from public.events')).toEqual([{ n: 0 }]);
  });
});

describe('the launch-hardening migration brings the live schema (4ad400c) up to schema.sql', () => {
  const oldSchemaSql = read('./fixtures/schema-4ad400c.sql');
  const migrationSql = read('./migrations/2026-12-21-launch-hardening.sql');
  let live: PGlite;
  /** The board and players straight after the migration, before any test clears the tables. */
  let afterMigration: { top: Top; hidden: unknown[] };

  /** Runs one statement on the migrated database as `anon`, returning column `r`. */
  async function liveAnon<T>(sql: string, params: unknown[] = []): Promise<T> {
    await live.exec('set role anon');
    try {
      return (await live.query<{ r: T }>(sql, params)).rows[0].r;
    } finally {
      await live.exec('reset role');
    }
  }
  const liveJoin = (token: string, nickname: string) =>
    liveAnon<Result>('select public.board_join($1, $2, null) as r', [token, nickname]);
  const liveTop = (period: string, token: string | null = null) =>
    liveAnon<Top>('select public.board_top($1, null, $2) as r', [period, token]);

  /** Both databases' answer to an owner query, for comparing them. */
  const both = async <T,>(sql: string) => [(await db.query<T>(sql)).rows, (await live.query<T>(sql)).rows];

  beforeAll(async () => {
    live = new PGlite();
    await live.exec('create role anon nologin; create role authenticated nologin;');
    await live.exec(oldSchemaSql);
    await live.exec(itemsSql);
    await live.exec(clockSql);
    // A player who joined before the migration, with points.
    await live.query("select public.board_clock('2027-01-13T12:00:00Z')");
    await liveJoin(tok(900), 'Before Launch');
    await liveAnon('select public.board_submit($1, $2::jsonb, false) as r', [tok(900), JSON.stringify([TASK])]);
    await live.exec(migrationSql);
    await live.exec(migrationSql); // safe to run twice
    afterMigration = {
      top: await liveTop('all', tok(900)),
      hidden: (await live.query('select nickname, hidden from public.players')).rows,
    };
  });

  beforeEach(async () => {
    await live.exec('reset role; truncate public.events, public.players;');
    await live.query('select public.board_clock($1::timestamptz)', [WEDNESDAY]);
  });

  it('fails fast on a stuck lock and says to run it as one transaction', () => {
    expect(migrationSql.replace(/^--.*\n|^\s*\n/gm, '').trimStart()).toMatch(/^set lock_timeout = '5s';/);
    expect(migrationSql).toMatch(/psql -1/);
  });

  it('is plain SQL for the SQL editor: no transaction lines, no test clock, no drops or deletes', () => {
    expect(migrationSql).not.toMatch(/^\s*(begin|commit)\s*;/im);
    expect(migrationSql).not.toMatch(/board_clock|board_test_clock|board_now\(\)\s*returns/);
    expect(migrationSql).not.toMatch(/\b(drop|delete|truncate)\b/i);
    expect(migrationSql).not.toMatch(/create\s+role/i);
  });

  it('defines every board function exactly as schema.sql does', async () => {
    const sql = `select p.proname, pg_get_functiondef(p.oid) as def
                   from pg_proc p where p.pronamespace = 'public'::regnamespace
                    and p.proname like 'board\\_%' and p.proname not in ('board_now', 'board_clock')
                  order by p.proname`;
    const [fresh, migrated] = await both<{ proname: string; def: string }>(sql);
    expect(migrated.map((f) => f.proname)).toEqual(fresh.map((f) => f.proname));
    expect(migrated).toEqual(fresh);
  });

  it('leaves the browser the same rights on every function and table', async () => {
    const [fresh, migrated] = await both(
      `select p.proname, has_function_privilege('anon', p.oid, 'execute') as anon,
              has_function_privilege('authenticated', p.oid, 'execute') as auth
         from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'board\\_%'
        order by p.proname`,
    );
    expect(migrated).toEqual(fresh);
    const [freshTables, migratedTables] = await both(
      `select c.relname, c.relrowsecurity,
              has_table_privilege('anon', c.oid, 'select, insert, update, delete') as anon
         from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
          and c.relname <> 'board_test_clock' order by c.relname`,
    );
    expect(migratedTables).toEqual(freshTables);
  });

  it('gives the tables the same columns, constraints and indexes', async () => {
    const [freshCols, migratedCols] = await both(
      `select table_name, column_name, data_type, is_nullable, column_default
         from information_schema.columns where table_schema = 'public' and table_name <> 'board_test_clock'
        order by table_name, column_name`,
    );
    expect(migratedCols).toEqual(freshCols);
    const [freshIdx, migratedIdx] = await both(
      `select indexname, indexdef from pg_indexes where schemaname = 'public' order by indexname`,
    );
    expect(migratedIdx).toEqual(freshIdx);
    const [freshCons, migratedCons] = await both(
      `select conrelid::regclass::text as tbl, conname, pg_get_constraintdef(oid) as def
         from pg_constraint where connamespace = 'public'::regnamespace order by tbl, conname`,
    );
    expect(migratedCons).toEqual(freshCons);
  });

  it('keeps a player who joined before it, visible and with their points', () => {
    expect(afterMigration.hidden).toEqual([{ nickname: 'Before Launch', hidden: false }]);
    expect(afterMigration.top.rows).toEqual([{ rank: 1, nickname: 'Before Launch', class: null, points: 20 }]);
    expect(afterMigration.top.me).toEqual({ rank: 1, nickname: 'Before Launch', points: 20 });
  });

  it('caps joins at 300 in 24 hours and 5,000 in all', async () => {
    const bulk = (count: number, at: string, from: number) =>
      live.query(
        `insert into public.players (token_hash, nickname, nickname_key, created_at)
         select sha256(int8send(g)), 'Bulk ' || g, 'bulk' || g, $3::timestamptz
           from generate_series($1::bigint, $1::bigint + $2::bigint - 1) g`,
        [from, count, at],
      );
    await bulk(299, '2027-01-13T16:00:00Z', 100_000);
    expect((await liveJoin(tok(1), 'Player 300')).ok).toBe(true);
    expect(await liveJoin(tok(2), 'Player 301')).toEqual({ ok: false, reason: 'busy' });
    await live.query("select public.board_clock('2027-01-14T16:00:01Z')");
    await bulk(4699, '2026-06-01T12:00:00Z', 200_000);
    expect((await liveJoin(tok(2), 'Player 5000')).ok).toBe(true);
    expect(await liveJoin(tok(3), 'Player 5001')).toEqual({ ok: false, reason: 'busy' });
  });

  it('leaves hidden players out of the board and gives them no me row', async () => {
    await liveJoin(tok(1), 'Spammer');
    await liveJoin(tok(2), 'Learner');
    await liveAnon('select public.board_submit($1, $2::jsonb, false) as r', [tok(1), JSON.stringify([TASK, QUIZ])]);
    await liveAnon('select public.board_submit($1, $2::jsonb, false) as r', [tok(2), JSON.stringify([TASK])]);
    await live.exec("update public.players set hidden = true where nickname = 'Spammer'");
    expect((await liveTop('all', tok(1))).rows).toEqual([{ rank: 1, nickname: 'Learner', class: null, points: 20 }]);
    expect((await liveTop('all', tok(1))).me).toBeNull();
  });

  it.each(['AbhlnavKarir', 'Admln', 'lIBA', 'Aclmin'])('refuses the look-alike reserved name %j', async (nickname) => {
    expect(await liveJoin(tok(4), nickname)).toEqual({ ok: false, reason: 'nickname-blocked' });
  });

  it.each(['Ilya', 'Carl', 'Arnav', 'Kirill', 'Vivek', 'Clara', 'Claude'])('still lets the real name %j join', async (nickname) => {
    expect((await liveJoin(tok(5), nickname)).ok).toBe(true);
  });
});
