import { normalize } from './normalize';
import { parseStory } from './parse';
import { getRule } from './rules';
import { finding } from './finding';
import { countWords, foundWords } from './wordMatch';
import { firstPlaceholder } from './placeholder';
import { isCircularReason } from './circular';
import type { Finding } from './types';

export type CheckOptions = {
  template?: 'connextra' | 'connextra-with-ends';
  backlog?: string[];
};

const MIN_WORDS = 6;
function key(text: string): string {
  return normalize(text).toLowerCase();
}

function wordCount(s: string): number {
  return s === '' ? 0 : s.split(' ').length;
}

const TOO_BIG_WORDS = 25;
const TOO_BIG_VERBS = 3;
const BRACKETS = /[()[\]{}]/;
// A sentence break: end punctuation, spaces, then a capital letter (flat, linear).
const SENTENCE_BREAK = /[.!?] +[A-Z]/g;
const ABBREVIATIONS = new Set([
  'approx', 'no', 'dr', 'mr', 'mrs', 'ms', 'inc', 'ltd', 'st', 'vs', 'etc', 'co', 'corp', 'jr', 'sr',
]);

function hasSentenceBreak(text: string): boolean {
  SENTENCE_BREAK.lastIndex = 0;
  for (let m = SENTENCE_BREAK.exec(text); m; m = SENTENCE_BREAK.exec(text)) {
    if (text[m.index] !== '.') return true;
    let start = m.index;
    while (start > 0 && /[A-Za-z]/.test(text[start - 1])) start--;
    if (!ABBREVIATIONS.has(text.slice(start, m.index).toLowerCase())) return true;
  }
  return false;
}

/**
 * "rename our account, set a limit" joins two features with a bare comma. A comma counts
 * only when the next word is an action verb from atomic's own commaVerbs list, so "my balance, including
 * pending purchases" or "my statement, sorted by date" stay quiet. Split on commas only: linear.
 */
function commaJoinsActions(means: string, verbs: string[]): boolean {
  return means
    .split(',')
    .slice(1)
    .some((part) => verbs.includes(part.trim().split(' ')[0] ?? ''));
}

// Parked item 4b: "screen 4", "wireframe #12", "ticket 481": a numbered outside reference.
// The phrase forms ("as per", "as discussed") are the rule's words in content/rules.json.
// a size is not a reference, so "screen 200%" and "screen 2x" stay quiet.
const NUMBERED_REFERENCE = /\b(?:wireframe|mock-?up|screen|figma|ticket)\s*#?\d+\b(?!\s*(?:%|x\b))/;
// Closed brackets and their contents (no nesting needed): linear.
const BRACKETED = /\([^()]*\)|\[[^[\]]*\]|\{[^{}]*\}/g;
// The minimal words that point at a picture; "e.g." and "i.e." are not references.
const SEE_REFERENCE = /^see /;

/**
 * the story with what minimal already flagged as a reference taken out: text in brackets and
 * its "see wireframe" words. What is left can still hold a reference of its own, such as "screen 4"
 * outside the brackets, which gets its own card.
 */
function withoutMinimalReferences(whole: string, minimalWords: string[]): string {
  let rest = whole.replace(BRACKETED, ' ');
  for (const w of minimalWords) if (SEE_REFERENCE.test(w)) rest = rest.split(w).join(' ');
  return rest;
}

// "Calendar year", "calendar month" and "calendar day(s)" are periods of time, not a screen widget.
const CALENDAR_PERIOD = /\bcalendar (?=(?:year|month|day|week)s?\b)/g;

function wordingFindings(story: string, means: string, ends: string | null): Finding[] {
  const out: Finding[] = [];
  const m = means.toLowerCase();
  // "24/7" and "12/31" are not alternatives, so blank the slash between digits.
  const forAtomic = m.replace(/(\d)\/(?=\d)/g, '$1 ');
  const forVague = ends ? `${m} ${ends.toLowerCase()}` : m;
  const wordsOf = (id: string) => getRule(id).words ?? [];

  if (foundWords(forAtomic, wordsOf('atomic')).length > 0 || commaJoinsActions(m, getRule('atomic').commaVerbs ?? [])) {
    out.push(finding('atomic'));
  }
  const whole = story.toLowerCase();
  const minimal = BRACKETS.test(story) || hasSentenceBreak(story) || foundWords(whole, wordsOf('minimal')).length > 0;
  if (minimal) out.push(finding('minimal'));
  // One card per defect: when minimal already flags the reference, as in "(see wireframe 4)", its card
  // covers it. A reference minimal did not flag still gets its own card.
  const rest = minimal ? withoutMinimalReferences(whole, wordsOf('minimal')) : whole;
  if (NUMBERED_REFERENCE.test(rest) || foundWords(rest, wordsOf('points-elsewhere')).length > 0) {
    out.push(finding('points-elsewhere'));
  }
  if (foundWords(m.replace(CALENDAR_PERIOD, ''), wordsOf('problem-oriented')).length > 0) {
    out.push(finding('problem-oriented'));
  }
  const vague = foundWords(forVague, wordsOf('unambiguous'));
  if (vague.length > 0) out.push(finding('unambiguous', vague.join('\u201D, \u201C')));
  if (wordCount(means) >= TOO_BIG_WORDS || countWords(m, wordsOf('too-big')) >= TOO_BIG_VERBS) {
    out.push(finding('too-big'));
  }
  if (ends && isCircularReason(means, ends)) out.push(finding('circular-reason'));
  return out;
}

/** Runs the structural rules. Rule text and severity come from content/rules.json. */
export function checkStory(text: string, opts: CheckOptions = {}): Finding[] {
  const clean = normalize(text);
  if (clean === '') return [finding('empty')];

  const parsed = parseStory(text);
  const out: Finding[] = [];

  // an unfilled template gap such as "<role>" blocks, whatever else the story gets right.
  const gap = firstPlaceholder(clean);
  if (gap) out.push(finding('placeholder', gap));

  // One card per defect: a reason finding replaces uniform, and uniform
  // (when a template is set) replaces the well-formed hint.
  let reasonFlagged = false;
  if (parsed.templateMatched && !parsed.ends) {
    out.push(finding('so-that'));
    reasonFlagged = true;
  } else if (parsed.templateMatched && parsed.endsKind === 'so') {
    out.push(finding('so-that-wording'));
    reasonFlagged = true;
  }

  let uniform = false;
  if (opts.template && !reasonFlagged) {
    const needsEnds = opts.template === 'connextra-with-ends';
    uniform = !parsed.templateMatched || (needsEnds && !parsed.ends);
  }
  if (uniform) out.push(finding('uniform'));
  else if (!parsed.templateMatched) out.push(finding('well-formed'));

  if (opts.backlog) {
    const mine = key(text);
    if (opts.backlog.some((b) => key(b) === mine)) out.push(finding('unique'));
  }

  const tooShort = wordCount(clean) < MIN_WORDS;
  const noAction = parsed.templateMatched && !parsed.meansAction;
  if (tooShort || noAction) out.push(finding('full-sentence'));

  if (parsed.means) out.push(...wordingFindings(clean, parsed.means, parsed.ends));

  return out;
}
