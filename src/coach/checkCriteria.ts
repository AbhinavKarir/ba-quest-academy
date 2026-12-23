import { normalize } from './normalize';
import { finding } from './finding';
import { foundWords, trimTo } from './wordMatch';
import { getRule } from './rules';
import { firstPlaceholder } from './placeholder';
import type { Finding } from './types';

type Kind = 'given' | 'when' | 'then';
const RANK: Record<Kind, number> = { given: 0, when: 1, then: 2 };

/** Clause keyword a word starts, or null. And/But are handled by the caller. */
function keywordOf(word: string): Kind | 'cont' | null {
  let end = word.length;
  while (end > 0 && ',;:.'.includes(word[end - 1])) end--;
  const w = word.slice(0, end).toLowerCase();
  if (w === 'given' || w === 'when' || w === 'then') return w;
  if (w === 'and' || w === 'but') return 'cont';
  return null;
}

type Clause = { kind: Kind; text: string };

/**
 * Reads the clauses of one criterion. A keyword counts when it
 * starts a line, or follows a comma, semicolon or full stop (so one-line
 * "Given x, When y, Then z" works). And/But count only at the start of a line
 * and repeat the previous keyword. In a one-line criterion with no commas or
 * semicolons ("Given x When y Then z"), a mid-line When right after a Given,
 * or Then right after a When, also counts; later When/Then words there are
 * read as plain words. With commas, a capital does the same job ("my cart is over $50 When I
 * apply it"). Single pass, linear time.
 */
function clausesOf(lines: string[]): { clauses: Clause[]; leading: boolean } {
  const parts: { kind: Kind; words: string[] }[] = [];
  let leading = true; // does the criterion open with a keyword?
  const free = lines.length === 1 && !/[,;]/.test(lines[0]);
  lines.forEach((line, n) => {
    const words = line.split(' ');
    for (let i = 0; i < words.length; i++) {
      const w = words[i];
      const last = parts[parts.length - 1];
      const k = keywordOf(w);
      let kind: Kind | null = null;
      if (i === 0 || /[,;.]$/.test(words[i - 1])) {
        if (k === 'cont' && i === 0 && last) kind = last.kind;
        else if (k !== null && k !== 'cont') kind = k;
        else if (n === 0 && i === 0) leading = false;
      } else if ((free || /^[WT]/.test(w)) && ((k === 'when' && last?.kind === 'given') || (k === 'then' && last?.kind === 'when'))) {
        kind = k;
      }
      if (kind) parts.push({ kind, words: [] });
      else last?.words.push(w);
    }
  });
  return { clauses: parts.map((p) => ({ kind: p.kind, text: p.words.join(' ') })), leading };
}

// A clause says something when it holds a word of two or more characters, or a number.
const SAYS_SOMETHING = /[\p{L}\p{N}]{2}|\p{N}/u;
const NAMES: Record<Kind, string> = { given: 'Given', when: 'When', then: 'Then' };
const KINDS: Kind[] = ['given', 'when', 'then'];

function joinNames(names: string[]): string {
  return names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

const NOT_GWT = 'is not in Given, When, Then form.';

// ", and the pass shows as expired": a new subject after the result, so a second outcome. A list
// ("the payee, the amount, and the date") has an earlier comma and stays one result.
const SECOND_RESULT = /^[^,]{1,300}, (?:and|but) (?:i|it|they|we|he|she|(?:the|a|an|my|our|their|no)(?: [a-z'-]{1,30}){1,3}) (?:is|are|was|gets?|shows?|sees?|has|have|will|can|cannot|does|do|goes|stops?|starts?|receives?|moves?|changes?|drops?|becomes?|stays?)\b/i;

/** How many results a criterion checks: its Then clauses, plus a second one joined with ", and". */
function outcomes(lines: string[]): number {
  const thens = clausesOf(lines).clauses.filter((c) => c.kind === 'then');
  return thens.length + (thens.some((c) => SECOND_RESULT.test(c.text)) ? 1 : 0);
}

// Words that show a criterion already covers something going wrong.
const GOES_WRONG = /\b(?:not|no|never|cannot|can't|isn't|don't|doesn't|won't|declin\w*|refus\w*|reject\w*|error\w*|expire\w*|fail\w*|invalid|wrong|missing|late|blocked|stop\w*|older|without|less than)\b/i;

/** A line of a plain checklist: a few words, and not a story pasted into the wrong box. */
function isChecklistLine(lines: string[]): boolean {
  return clausesOf(lines).clauses.length === 0 && lines.every((l) => l.split(' ').length >= 3 && !/^as an? /i.test(l));
}

/** What is wrong with one criterion's shape, as the end of "Criterion 2 ...", or null when it is sound. */
function shapeProblem(lines: string[]): string | null {
  const { clauses, leading } = clausesOf(lines);
  if (clauses.length === 0) return NOT_GWT;
  const missing = KINDS.filter((k) => !clauses.some((c) => c.kind === k)).map((k) => NAMES[k]);
  if (missing.length > 0) return `is missing its ${joinNames(missing)}.`;
  const empty = KINDS.filter((k) => clauses.some((c) => c.kind === k && !SAYS_SOMETHING.test(c.text)));
  if (empty.length > 0) return `has nothing after ${joinNames(empty.map((k) => `“${NAMES[k]}”`))}.`;
  const ordered = clauses.every((c, i) => i === 0 || RANK[c.kind] >= RANK[clauses[i - 1].kind]);
  return leading && ordered ? null : 'has its parts out of order.';
}

const NOT_PUNCTUATION = /[^\s.,;:!]/;
// "Then it works", "Then everything will work": the whole result is that something works.
const JUST_WORKS = /^(?:it|this|that|everything|all|the [a-z]+(?: [a-z]+)?) (?:just )?(?:works?|(?:will|should) work|is working)$/;
// "Then the experience is good": the whole result is an opinion.
const JUST_OPINION = /^[a-z ]{1,60} (?:is|are|looks?|feels?) (?:very |really |all )?(?:good|great|nice|fine|ok|okay|better|happy|satisfied|right)$/;

/** The words in a criterion's result that nobody can mark pass or fail, or null. */
function untestableWords(lines: string[]): string | null {
  const { clauses } = clausesOf(lines);
  // A checklist line has no Then, so the whole line is the result.
  const results = clauses.length === 0 ? lines : clauses.filter((c) => c.kind === 'then').map((c) => c.text);
  for (const result of results) {
    const text = trimTo(result.toLowerCase(), NOT_PUNCTUATION);
    if (JUST_WORKS.test(text) || JUST_OPINION.test(text)) return text;
    const hit = foundWords(text, getRule('ac-untestable').words ?? [])[0];
    if (hit) return hit;
  }
  return null;
}

// Leading list marker such as a dash, star, bullet, "1." or "2)". Anchored, so linear.
const BULLET = /^(?:[-*\u2022]|\d{1,3}[.)])\s+/;
// Jira-style label such as "AC1:" or "AC 2:" before the clause. Anchored, so linear.
const AC_LABEL = /^ac ?\d{1,3}[:.)]?\s+/i;
// "**Given** my card is active", as pasted from a ticket. Anchored, so linear.
const BOLD_KEYWORD = /^[*_]{1,3}(given|when|then|and|but):?[*_]{1,3}:?/i;
const KEYWORD_START = /^(?:given|when|then|and|but)\b/i;

/** "Scenario: ..." lines and headings such as "Acceptance criteria:" are not clauses. */
function isHeading(line: string): boolean {
  return /^scenario\b/i.test(line) || (line.endsWith(':') && !KEYWORD_START.test(line));
}

/**
 * Splits raw text into criteria: blank lines, headings or lines starting with
 * "Given" begin a new one. Bullets and "AC1:" labels are stripped first.
 */
function splitCriteria(text: string): string[][] {
  const out: string[][] = [];
  let cur: string[] = [];
  let gap = false; // a blank line since the last clause
  const flush = () => {
    if (cur.length > 0) out.push(cur);
    cur = [];
    gap = false;
  };
  for (const raw of text.split(/\r\n|\r|\n/)) {
    const line = normalize(raw).replace(BULLET, '').replace(AC_LABEL, '').replace(BOLD_KEYWORD, '$1');
    if (line === '') {
      gap = true;
      continue;
    }
    if (isHeading(line)) {
      flush();
      continue;
    }
    // A blank line ends a criterion, unless the next line carries on one that has no Then yet.
    const carriesOn = /^(?:when|then|and|but)\b/i.test(line) && !cur.some((l) => /\bthen\b/i.test(l));
    // "When ..., then ..." on one line after a finished criterion is the next one, missing its Given.
    const nextOne = /^when\b/i.test(line) && /\bthen\b/i.test(line) && cur.some((l) => /\bthen\b/i.test(l));
    // One plain line right above a Given is a title ("Expired coupon"), not a criterion.
    if (/^given\b/i.test(line) && !gap && cur.length === 1 && !KEYWORD_START.test(cur[0])) cur = [];
    if (/^given\b/i.test(line) || nextOne || (gap && !carriesOn)) flush();
    gap = false;
    cur.push(line);
  }
  flush();
  return out;
}

const SHAPES_SHOWN = 3;

/** "Criterion 2 is missing its Then. Criterion 4 has its parts out of order." */
function describeShapes(shapes: { name: string; problem: string }[], total: number): string {
  if (total > 1 && shapes.length === total && shapes.every((s) => s.problem === shapes[0].problem)) {
    return shapes[0].problem === NOT_GWT
      ? 'None of these criteria are in Given, When, Then form.'
      : `Every criterion ${shapes[0].problem}`;
  }
  const said = shapes.slice(0, SHAPES_SHOWN).map((s) => `${s.name} ${s.problem}`);
  const left = shapes.length - said.length;
  if (left > 0) said.push(`${left} more ${left === 1 ? 'needs' : 'need'} the same check.`);
  return said.join(' ');
}

export type CriteriaOptions = {
  /**
   * The learner's own story (the Story Lab), where no task sets the form. A plain checklist is then
   * as good as Given/When/Then.
   */
  ownStory?: boolean;
};

/** Checks acceptance criteria (Given/When/Then). Rule text comes from content/rules.json. */
export function checkCriteria(text: string, { ownStory = false }: CriteriaOptions = {}): Finding[] {
  const criteria = splitCriteria(text);
  if (criteria.length === 0) return [finding('ac-missing')];

  // With several criteria, each card says which one it means.
  const nameOf = (i: number) => (criteria.length === 1 ? 'This criterion' : `Criterion ${i + 1}`);
  const shapes = criteria.flatMap((lines, i) => {
    const problem = ownStory && isChecklistLine(lines) ? null : shapeProblem(lines);
    return problem === null ? [] : [{ name: nameOf(i), problem }];
  });
  const many = criteria.flatMap((lines, i) =>
    outcomes(lines) >= 2 ? [nameOf(i)] : [],
  );

  const out: Finding[] = [];
  // an unfilled template gap such as "<the event>" blocks (firm).
  const gap = firstPlaceholder(criteria.map((c) => c.join(' ')).join(' '));
  if (gap) out.push(finding('placeholder', gap));
  if (shapes.length > 0) out.push(finding('ac-structure', describeShapes(shapes, criteria.length)));
  if (many.length > 0) out.push(finding('ac-one-outcome', many[0]));
  const untestable = criteria.map(untestableWords).find((w) => w !== null);
  if (untestable) out.push(finding('ac-untestable', untestable));
  const vague = foundWords(criteria.map((c) => c.join(' ')).join(' ').toLowerCase(), getRule('unambiguous').words ?? []);
  if (vague.length > 0) out.push(finding('unambiguous', vague.join('\u201D, \u201C')));
  return out;
}

/**
 * True when there is one criterion and it covers only the normal case. Not a finding, because one good
 * criterion is not a mistake: the coach offers it as a next step once nothing else is left.
 */
export function onlyNormalCase(text: string): boolean {
  const criteria = splitCriteria(text);
  return criteria.length === 1 && !GOES_WRONG.test(criteria[0].join(' '));
}

/**
 * How many criteria are sound: every part of Given/When/Then filled in and in order, no unfilled
 * template gap, and a result someone could check. A lesson task with criteria needs at least one;
 * the coach's criteria findings themselves stay hints.
 */
export function wellFormedCriteria(text: string): number {
  return splitCriteria(text).filter(
    (lines) =>
      !lines.some((l) => firstPlaceholder(l) !== null) && shapeProblem(lines) === null && untestableWords(lines) === null,
  ).length;
}

/** The hints that block a task while it has no sound criterion yet. */
export function criteriaGate(text: string): string[] {
  return wellFormedCriteria(text) === 0 ? ['ac-structure', 'ac-missing', 'ac-untestable'] : [];
}
