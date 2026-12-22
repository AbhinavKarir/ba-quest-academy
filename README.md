# BA Quest Academy

A free, browser-based learning game where you practise writing user stories and acceptance criteria, and get explained, rule-based feedback from a coach. It is an independent educational project, built by Abhinav Karir.

## Run it

```
npm install
npm run dev
npm test
```

`npm run build` creates the production bundle in `dist/` (served under `/ba-quest-academy/`).

## Leaderboard

The Leaderboard page has two views. "My best" works from the progress saved in the browser and needs no network. The online board (weekly, all-time and class boards, joined with a nickname) is opt-in and is switched off until it is configured: with no values set, the page says "The online board isn't switched on yet." and nothing is sent.

It is switched on by two build-time environment variables:

- `VITE_BOARD_URL`: the Supabase project URL.
- `VITE_BOARD_KEY`: the project's publishable key (`sb_publishable_...`, or the legacy `anon` key). Never a secret or `service_role` key.

No keys are kept in this repository; `.env.local` and other `*.local` files are ignored by Git. The database (tables, rules, the five functions the browser may call, and the setup steps) is described in [`supabase/README.md`](supabase/README.md). What the board stores is on the site's Privacy page.

### Trying the board locally

The published site uses a Supabase project. To try the online leaderboard on your own machine without it, run the local stand-in, which runs the same database files (`supabase/schema.sql`, `items.sql`) in PGlite and answers the same calls:

```
npm run board:dev
```

It listens on `http://127.0.0.1:54321` and accepts the key `dev`. Then start the site with the board pointed at it, for example in `.env.local`:

```
VITE_BOARD_URL=http://127.0.0.1:54321
VITE_BOARD_KEY=dev
```

Plain http is allowed only in `npm run dev`, or in a build made with `VITE_BOARD_ALLOW_HTTP=1`; a normal production build refuses it. Pass a port and `--key <value>` to change them, or `--data <folder>` to keep the rows between runs (otherwise they vanish when the server stops). It is a development tool only and is never deployed.

## Regenerating the cheat sheet

`public/ba-quest-cheat-sheet.pdf` is built from `content/templates.json`, `content/glossary.json` and the footer disclaimer in `src/layout/footerText.ts`. After editing any of them, run:

```
python3 scripts/cheatsheet.py
```

(or `npm run cheatsheet`) and commit the new PDF. It needs Python 3 and `reportlab` (`pip install reportlab`), used only at build time. The script exits with an error if the content no longer fits on one page. The page keeps its content inside 210 x 279 mm, so it prints on A4 and on Letter. It uses the built-in Helvetica and Times fonts in place of Public Sans and Source Serif.

## Copyright

© 2026 Abhinav Karir. All rights reserved.

The code and teaching content are not licensed for reuse; third-party work the site uses keeps its own licence (see the Credits page and the licence files in the repository).
