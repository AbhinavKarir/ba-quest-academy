# Adding content

Levels and expert mode are plain JSON files. You do not need to change any code.
The game picks the files up on its own, and the tests tell you what to fix.

## Add a level

1. Create `content/levels/level-N.json`. The file name does not matter, but the
   `n` field does: levels must be numbered 1, 2, 3 with no gaps or repeats.
2. Fill in these fields:
   - `id`, `n`, `title`, `skill`, `scenario` (a fictional banking situation), `jobAnchor`
   - `lesson`: a list of short paragraphs, 180 words or fewer in total
   - `examples.good` and `examples.bad`: each has `story`, `why` and optional `criteria`.
     The bad one also needs `expectRule`, the id of the coach rule it should trigger
     (ids are in `content/rules.json`)
   - `research`: `text` (60 words or fewer) and `sourceId`
   - `lessonSources` (optional): reference ids for lesson claims the research card does not cover
   - `tasks`: at least one. Each has `id`, `prompt`, `kind` (`story` or
     `story+criteria`), an optional `starter` and an optional `mustClear`
   - `mustClear` (optional): coach rule ids the task must clear, even when the rule is
     only a hint elsewhere. Use it so a task practises its own lesson: Level 3 lists
     its four quality checks, Levels 4 and 6 list `too-big`. Those findings show as
     "Fix this to continue" and count as "to fix" on that task only. The ids must be in
     `content/rules.json`. Add a passing answer for the task to `PASSING_ANSWER` in
     `src/content/levelContent.test.ts`, so the tests prove the gate can be passed.
     The starter must trigger at least one of the ids, and the good example none.
   - A task passes when the learner presses Check my story and nothing firm, likely or
     on `mustClear` is left. A `story+criteria` task also needs at least one criterion
     written as Given, When, Then.
   - `quiz`: exactly 3 questions, each with `id`, `prompt`, `options` (at least 2, each
     with `id` and `text`), `answer` (one of the option ids) and `explain`
   - `badge`: `id`, `name`, `reason`
3. Ids must be unique: levels, tasks in a level, quiz questions in a level,
   options in a question, and badges across the whole game.

## Add an expert item

Edit `content/expert.json`. It has an `intro`, a `badge`, and a list of `items`.
Each item has `id`, `story`, `options`, `answer` and `explain`. Write the
explanations by hand. Expert answers are never graded by the coach.

## Add challenges

Challenges live in `content/challenges/`, one file per kind: `fix.json`, `spot.json`,
`split.json` and `prioritise.json`. Each is `{ "items": [...] }` and every item repeats
its `kind`. Ids are unique across all four files. Order in the file is the order shown.

- Fix the story: `id`, `kind`, `title`, `prompt`, `starter`, `explain`, optional
  `mustClear` (coach rule ids from `content/rules.json`).
- Spot the problem: `id`, `kind`, `title`, `story`, optional `criteria`, 3 or 4
  `options` (`id`, `text`), `answer` (an option id), `explain`.
- Split the epic: `id`, `kind`, `title`, `epic`, 4 to 8 `cards`, 2 to 4 `slices`
  (`id`, `label`), `answer` (slice id to a list of card ids; every card in exactly one
  slice), `explain`.
- Prioritise the backlog: `id`, `kind`, `title`, `brief`, `capacity`, 5 to 8 `items`
  (`id`, `text`, `points`, optional `mustReason`), `requiredMust` (item ids that must be
  Must; their points cannot add up to more than `capacity`), `explain`.

## Add a case study

One file per case in `content/cases/`, sorted by file name. Fields: `id`, `title`,
`scenario`, `brief` (paragraphs), 2 to 4 fictional `stakeholders` (`name`, `role`,
`quote`), `task` (`prompt`, `kind` always `story+criteria`, `count` 2 or 3), `model`
(one `story`, `criteria` and `why` per task, so as many as `count`), an optional
`compareNote` (one sentence shown with the model answer, such as a dependency between
stories) and `sources` (at least one id from `content/references.json`). Model stories in
a case must all be different: a learner's answer passes only when every story differs.

## Toolkit and site files

- `content/glossary.json`: `{ "terms": [{ "term", "definition", "sourceId"? }] }`. Terms are
  unique ignoring case.
- `content/interview.json`: `{ "questions": [{ "id", "question", "answer": [paragraphs],
  "sourceId"? }] }`.
- `content/templates.json`: `{ "templates": [{ "id", "title", "body", "note" }] }`.
- `content/site.json`: `name`, `linkedin` (https URL), `email` (an address or `null`),
  `photo` (`null`, or a relative path starting with `images/`; put the file in `public/images/`), `bio` (paragraphs).

Every `sourceId` must be an id in `content/references.json`.

The cheat sheet PDF (`public/ba-quest-cheat-sheet.pdf`) is built from `content/templates.json`,
`content/glossary.json` and the footer disclaimer (`src/layout/footerText.ts`). After changing any of them, run `npm run cheatsheet` and
commit the new PDF; a test fails with "The cheat sheet is out of date." until you do.

Update `lastUpdated` in `content/site.json` (format `YYYY-MM-DD`) whenever content changes; the home page shows it as "Last updated".

## Citing sources

Every factual claim needs a source. `research.sourceId` must be an id in
`content/references.json`. To cite something new, add it there first. Paraphrase
in your own words and never copy source text.

## Copy rules

- Plain language, sentence case, no em dashes, no emoji, no all-caps words.
- No invented statistics.
- No IIBA marks in names or titles.
- Banking scenarios are fictional. The screen says so.
- The coach checks structure, not business value. Do not promise more.
- Use curly quotes (’ “ ”) in anything a learner reads: content JSON, JSX text, labels and status copy. `src/test/curlyQuotes.test.tsx` fails on a straight ' or " in content or on any page. Keep straight quotes only in code, ids, URLs and learner-input fixtures; the coach folds both kinds, so a learner can type either.

## Check your work

Run `npx vitest run` and `npm run build`. The loader names the file and the
field when something is wrong, for example
`content/levels/level-2.json: quiz[1].answer "c" is not one of the option ids`.
