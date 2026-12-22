import { normalize } from './normalize';
import { finding } from './finding';
import { foundWords } from './wordMatch';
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

/**
 * Reads the keyword sequence of one criterion. A keyword counts when it
 * starts a line, or follows a comma, semicolon or full stop (so one-line
 * "Given x, When y, Then z" works). And/But count only at the start of a line
 * and repeat the previous keyword. In a one-line criterion with no commas or
 * semicolons ("Given x When y Then z"), a mid-line When right after a Given,
 * or Then right after a When, also counts; later When/Then words there are
 * read as plain words. Single pass, linear time.
 */
function clauseKinds(lines: string[]): { kinds: Kind[]; leading: boolean } {
  const kinds: Kind[] = [];
  let leading = true; // does the criterion open with a keyword?
  let first = true;
  const free = lines.length === 1 && !/[,;]/.test(lines[0]);
  for (const line of lines) {
    const words = line.split(' ');
    let atStart = true;
    for (let i = 0; i < words.length; i++) {
      const w = words[i];
      const prev = words[i - 1] ?? '';
      const boundary = i === 0 || /[,;.]$/.test(prev);
      if (boundary) {
        const k = keywordOf(w);
        if (k === 'cont' && i === 0 && kinds.length > 0) kinds.push(kinds[kinds.length - 1]);
        else if (k !== null && k !== 'cont') kinds.push(k);
        else if (first && atStart && i === 0) leading = false;
      } else if (free) {
        const k = keywordOf(w);
        const last = kinds[kinds.length - 1];
        if ((k === 'when' && last === 'given') || (k === 'then' && last === 'when')) kinds.push(k);
      }
      atStart = false;
    }
    first = false;
  }
  return { kinds, leading };
}

function structureOk(kinds: Kind[], leading: boolean): boolean {
  if (!leading || !kinds.includes('given') || !kinds.includes('when') || !kinds.includes('then')) return false;
  for (let i = 1; i < kinds.length; i++) if (RANK[kinds[i]] < RANK[kinds[i - 1]]) return false;
  return true;
}

// Leading list marker such as a dash, star, bullet, "1." or "2)". Anchored, so linear.
const BULLET = /^(?:[-*\u2022]|\d{1,3}[.)])\s+/;
// Jira-style label such as "AC1:" or "AC 2:" before the clause. Anchored, so linear.
const AC_LABEL = /^ac ?\d{1,3}[:.)]?\s+/i;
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
  const flush = () => {
    if (cur.length > 0) out.push(cur);
    cur = [];
  };
  for (const raw of text.split(/\r\n|\r|\n/)) {
    const line = normalize(raw).replace(BULLET, '').replace(AC_LABEL, '');
    if (line === '' || isHeading(line)) {
      flush();
      continue;
    }
    if (/^given\b/i.test(line)) flush();
    cur.push(line);
  }
  flush();
  return out;
}

/** Checks acceptance criteria (Given/When/Then). Rule text comes from content/rules.json. */
export function checkCriteria(text: string): Finding[] {
  const criteria = splitCriteria(text);
  if (criteria.length === 0) return [finding('ac-missing')];

  let badStructure = false;
  let manyOutcomes = false;
  for (const lines of criteria) {
    const { kinds, leading } = clauseKinds(lines);
    if (!structureOk(kinds, leading)) badStructure = true;
    if (kinds.filter((k) => k === 'then').length >= 2) manyOutcomes = true;
  }

  const out: Finding[] = [];
  // an unfilled template gap such as "<the event>" blocks (firm).
  const gap = firstPlaceholder(criteria.map((c) => c.join(' ')).join(' '));
  if (gap) out.push(finding('placeholder', gap));
  if (badStructure) out.push(finding('ac-structure'));
  if (manyOutcomes) out.push(finding('ac-one-outcome'));
  const vague = foundWords(criteria.map((c) => c.join(' ')).join(' ').toLowerCase(), getRule('unambiguous').words ?? []);
  if (vague.length > 0) out.push(finding('unambiguous', vague.join('\u201D, \u201C')));
  return out;
}

/**
 * How many criteria have a sound Given/When/Then structure (no ac-structure issue) and no unfilled
 * template gap. A lesson task with criteria needs at least one; the coach's
 * structure findings themselves stay hints.
 */
export function wellFormedCriteria(text: string): number {
  return splitCriteria(text).filter((lines) => {
    if (lines.some((l) => firstPlaceholder(l) !== null)) return false;
    const { kinds, leading } = clauseKinds(lines);
    return structureOk(kinds, leading);
  }).length;
}
