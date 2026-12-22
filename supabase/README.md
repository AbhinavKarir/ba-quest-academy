# The online board's database

The online leaderboard keeps its scores in a Supabase project (hosted Postgres). This folder holds
everything the database needs. Nothing here holds a project URL or key, and nothing should.

| File | What it is |
| --- | --- |
| `schema.sql` | The tables, the rules and the five functions the browser may call. Run it first. Safe to run again. |
| `items.sql` | Generated from `content/` by `npm run board:items`: the items a learner can finish and their points, plus the blocked words and reserved names. Run it after `schema.sql`, and again whenever content changes. |
| `test-clock.sql` | For tests and the local board server only. It lets them set the time. **Never run it in Supabase.** |
| `migrations/2026-12-21-launch-hardening.sql` | Brings the live database (made by `schema.sql` as of commit 4ad400c) up to the current `schema.sql`: join caps, hidden players, the stricter reserved-name key. Safe to run twice. Run it only with the owner's OK, in the SQL editor or with `psql -1`. |
| `fixtures/schema-4ad400c.sql` | For tests only: `schema.sql` as the live database has it before that migration. **Never run it in Supabase.** |
| `schema.test.ts` | Runs the SQL files in PGlite (Postgres in memory) and tests every rule as the browser's role. It also applies the old schema and then the migration, and checks the result matches a fresh `schema.sql`. |

## Tables

- **players**: one row per learner on the board: a random id, the SHA-256 hash of their secret token (never the token), their nickname, the nickname's matching key (lower case, no spaces, dashes or underscores, look-alike digits turned into letters; it must be unique), an optional class code, when they joined, a list of their recent rename times (older ones drop off; only the last 24 hours matter for the rename limit), and `hidden`, which only the owner sets (see Moderation).
- **events**: one row per finished item per player: the item, its points, the time, and whether it counts toward the week. Items finished before joining are sent as a backfill and count toward all time only. Each item counts once per player.
- **items**: the allow-list. Only these items earn points, and the points come from here, never from the browser: task 20, quiz 30, expert item 10, challenge 15, case study 40 (the same as XP in the game).
- **blocked_words**: blocked words and reserved names for the nickname filter. Most blocked words block a nickname or class code that contains them anywhere. Words marked `whole_only` (in `content/board-words.json`, the `wholeOnly` list) block only a nickname that is exactly that word, because they sit inside real names and ordinary words: Harshita, Kshitij, Peacock, Scunthorpe. A few reserved names (abhinav, admin, iiba, moderator) also block any nickname that starts with them. Reserved names are also compared under a stricter key, where rn reads as m, vv as w, cl as d, and l or | as i, so AbhlnavKarir, Admln, Aclmin and lIBA are refused. Blocked words never use the stricter key, so names such as Ilya, Carl, Arnav and Clara pass. Its one known cost: Liba is refused, because it is the same key as lIBA.

Nothing else is stored in these tables: no email, no IP address, no browser details. Supabase may keep its own server logs and backups, which can include IP addresses, under its own privacy policy, as the Privacy page says.

## Functions the browser can call

Each returns JSON with `ok: true`, or `ok: false` and a `reason`.

- **board_join(token, nickname, class)**: joins the board. Reasons: `token`, `nickname-format`, `nickname-blocked`, `nickname-taken`, `class-format`, `class-blocked`, `already-joined`, `busy` (30 joins in the last minute or 300 in the last 24 hours across the board, or 5,000 players on the board).
- **board_submit(token, items, backfill)**: records finished items, each `{ "kind": "task", "id": "the-card/write-balance-story" }`. Unknown and repeated items, and ids over 120 characters, are skipped and counted in `skipped`; `added` and `points` say what this call added. Reasons: `token`, `not-joined`, `items` (not a list), `too-many` (over 200 in one call), `slow-down` (more than 60 new weekly items in 10 minutes; a backfill is not limited because it never counts toward a week).
- **board_rename(token, nickname, class)**: changes the nickname and class code (an empty class clears it). Same reasons as joining, plus `not-joined` and `slow-down` (more than 3 changes in 24 hours).
- **board_leave(token)**: deletes the player and all their events. Safe to repeat.
  The outer cap on a request's size is Supabase's API gateway body limit; these checks keep each call's work small within it.
- **board_top(period, class, token)**: the top 50 for `week` (from Monday 00:00 Toronto time) or `all` time, optionally for one class: `rows` of rank, nickname, class and points, `me` (the caller's own place when the token matches a player), and `weekStart`. Hidden players are left out of the rows and the ranks. A hidden player's own call gets `me` as null, the same as a learner who is not on that board, so their page shows no place line rather than a wrong one. Equal points share a rank; whoever reached the total first is listed first. Reasons: `period`, `class-format`. It is declared volatile, although it only reads, so the API accepts it by POST only and a token never ends up in a URL.

Item keys are `task:<levelId>/<taskId>`, `quiz:<levelId>`, `expert:<id>`, `challenge:<id>` and `case:<id>`; `scripts/board-keys.mjs` holds these rules and the nickname rules for the browser code to mirror.

## The security model in plain words

- The browser is not trusted. Anyone can read the site's code and call these functions by hand, so the database checks everything itself.
- The browser's public key only lets it call the five functions above. It cannot read, add, change or delete any table row directly: every right on the tables is taken away from the browser's roles, and row-level security is on with no policies. The functions run with the database owner's rights and check the token, items, limits and names before they touch a row.
- A player is known only by a random 64-character secret token made in their browser. The database keeps only its SHA-256 hash, so a leaked table does not let anyone act as a player. Another player's token cannot be guessed, and no function returns ids or hashes.
- Points come from the allow-list, each item once, so a forged request cannot add more than finishing every item would. The board still says it is for fun and may be imperfect: someone can claim items they did not finish, because the browser cannot prove it.
- Nicknames and class codes are checked against a short list of blocked words (after removing spaces, dashes and underscores and turning look-alike digits into letters) and nicknames against reserved names. To keep real names working, many words block only an exact match, so a blocked word hidden inside a longer nickname can get through. No filter catches everything: **moderation is by hiding or deleting rows** (see Moderation below).
- Don't add other tables to the public schema in this project.

### Moderation

Run these in the Supabase dashboard, **SQL Editor**. They run as the owner, so the browser's rules do not apply.

Hiding is for bursts of fake players. A hidden player can leave and join again under the same name, and a backfill brings their all-time points back, so hiding does not stop a person. For an abusive or impersonating name, delete the row and add the word to `content/board-words.json` (then run `npm run board:items` and `items.sql`).

Hide one player from every board (their row, points and nickname stay; set `false` to show them again):

```sql
update public.players set hidden = true where nickname_key = public.board_key('Lol Bot 01');
```

Delete a burst of fake players and, by cascade, all their events (check the count with a `select` first):

```sql
select count(*) from public.players
 where created_at between '2027-01-13 17:00+00' and '2027-01-13 17:30+00';
delete from public.players
 where created_at between '2027-01-13 17:00+00' and '2027-01-13 17:30+00';
```

To remove one abusive nickname or class code, delete that row (Table Editor, `players`) or clear its `class_code`.

### Known limits

- The rate limits are a guard against load and abuse, not against cheating. A forged call can claim every item on the allow-list, which reaches the same total as a learner who really finished everything.
- Leaving and joining again starts a new player, so it also resets the rename and rate-limit windows.
- The join limits are global: 30 joins a minute, 300 in any 24 hours, and 5,000 players in all. A script that keeps joining can hold them busy and turn real learners away as `busy` until the window moves or the owner deletes the fake players (see Moderation). At 300 a day, a script needs about 17 days to reach 5,000.
- A backfill has no rate limit and never counts toward a week, so each fake player can claim every item on the allow-list at once and crowd the all-time top 50. Hide them or delete the burst. A time limit on backfill was considered and left out: a learner who is offline when they join, or whose saved list of items is unreadable, sends their backfill later, sometimes much later.
- `board_top` adds up every event on each call (the owner ruled out keeping running totals for launch). The caps bound that work: 5,000 players times the 44 items on the allow-list is at most 220,000 events, about 40 MB with the players table, and `board_top` over that took about 65 ms in PGlite. Anyone can still call `board_top` in a loop, which costs CPU on a small instance.
- The free plan's database limit is **500 MB**. Past it, Supabase puts the project in read-only mode. The caps keep the board's own tables far below that, but Supabase's own data (logs, Auth) also counts. Turn on the disk-usage email alert in the dashboard (Launch checklist) so a surprise shows up early.
- A word-list change (new blocked or reserved words, or the stricter look-alike key) can leave a live player with a nickname that is now refused. `board_rename` checks the nickname even when only the class changes, so that player cannot change their class until they also pick a new nickname.
- The reserved prefix `abhinav` blocks the site owner too. To use such a nickname, set `nickname` and `nickname_key` (the matching key, for example `abhinavk`) directly on your row in the Table Editor, `players`.

### Cleaning up players who never scored

People who join and never finish an item leave an empty row. To clear those older than a week, run this in the SQL editor now and then:

```sql
delete from public.players p
 where created_at < now() - interval '7 days'
   and not exists (select 1 from public.events e where e.player_id = p.id);
```

## Setting it up (later, when Abhinav is ready)

1. Create a free project at supabase.com. Choose the **Canada (Central)** region. Keep the database password in a password manager; the site never needs it.
2. In the project, open **SQL Editor**, paste the whole of `supabase/schema.sql`, and run it.
3. Paste the whole of `supabase/items.sql` and run it.
4. Open **Project Settings**, then **API Keys**. Copy the **Project URL** and the **Publishable key** (it starts `sb_publishable_`). If the project shows only legacy keys, the `anon` public key works the same way. Never copy a secret key (`sb_secret_…`) or the `service_role` key.
5. The project URL goes in `VITE_BOARD_URL` and the key in `VITE_BOARD_KEY`. For the published site, set two values on GitHub under **Settings**, **Secrets and variables**, **Actions**: on the **Variables** tab, `BOARD_URL` (the project URL), and on the **Secrets** tab, `BOARD_KEY` (the publishable key). The deploy workflow passes them to the build; until both are set the published board stays switched off. The publishable key is public by design (it ships in the site's JavaScript) and is safe only because of the rules above, but `BOARD_KEY` is still a secret: GitHub shows a variable's value in the public Actions log, and masks a secret's, so a secret key pasted there by mistake is not published. For a local trial, put them in a `.env.local` file, which Git ignores. Never commit them. The site and the deploy workflow refuse a secret key (`sb_secret_…`) or a JWT key whose role is not `anon`: the board stays off, and the deploy stops before the build. If the deploy ever stops with 'BOARD_KEY is a secret key', rotate that key in Supabase now.
6. After any change to `content/`, run `npm run board:items`, commit `items.sql`, and run it again in the SQL editor.

Running `schema.sql` again after an update is safe: it creates what is missing, adds newer columns to tables made by an older version (for example `prefix` and `whole_only` on `blocked_words`, and `hidden` on `players`), and replaces the functions. It never drops a table or deletes rows. For a database made by the older version, the same change is in `migrations/2026-12-21-launch-hardening.sql` (applied to the live project on 21 December 2026).

## Launch checklist

1. Create the Supabase project in the **Canada (Central)** region.
2. Run `schema.sql`, then `items.sql`, in the SQL editor. Never run `test-clock.sql` there.
3. Set the repository variable `BOARD_URL` and the repository secret `BOARD_KEY` (step 5 above).
4. Set `email` in `content/site.json`, so the board shows its "Report a nickname" link (it is hidden while the email is empty).
5. Run a security review over `supabase/` and `src/leaderboard`, and fix what it finds.
6. Open Supabase's **Security Advisor** and clear its warnings.
7. If the **GraphQL** extension (`pg_graphql`) is on and unused, turn it off under **Database**, **Extensions**.
8. With the owner's OK, run `migrations/2026-12-21-launch-hardening.sql` on the live project (it was made from an older `schema.sql`). Then check that `players` has a `hidden` column.
9. **Authentication**, **Sign In / Providers**: turn off **Allow new users to sign up**, and keep **Allow anonymous sign-ins** off. The board never uses Supabase Auth, and open sign-ups let anyone add users and get an `authenticated` token.
10. **Storage**: confirm there are no buckets. **Database**, **Publications**: confirm the `supabase_realtime` publication has no tables. In the SQL editor, `select * from pg_publication_tables where pubname = 'supabase_realtime';` should return no rows.
11. Turn on the disk-usage email alert (organization or project **Usage** settings), so you hear before the 500 MB free-plan limit makes the project read-only.
12. Smoke test on the published site: join, finish an item and see it submitted, see the top 50, then leave. Also check that a GET to `/rest/v1/rpc/board_top` and a GET to `/rest/v1/players` with the publishable key are both refused.
13. Know that a free project pauses after 7 days without activity. If the board stops answering, open the dashboard and press **Resume**.
14. After any change to `content/`, run `npm run board:items` and run `items.sql` again.
