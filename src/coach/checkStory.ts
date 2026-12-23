import { normalize } from './normalize';
import { parseStory, withoutLead } from './parse';
import { getRule } from './rules';
import { finding } from './finding';
import { countWords, foundWords, trimTo } from './wordMatch';
import { firstPlaceholder } from './placeholder';
import { isCircularReason } from './circular';
import { nameAsRole, readPastSlips } from './slips';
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
function commaJoinsActions(means: string, verbs: string[], nounVerbs: string[]): string | null {
  const next = means
    .split(',')
    .slice(1)
    .map((part) => part.trim().split(' ', 2))
    .find(([word, after]) => verbs.includes(word) || (nounVerbs.includes(word) && DETERMINER.has(after)));
  return next === undefined ? null : `, ${next[0]}`;
}

const WORD_CHAR = /[a-z0-9&/]/;
const JOIN = new Set(['and', 'or', '&', '/', 'plus', 'then']);
// Words that can sit between the join and the second action: "and then pay", "and I also want to pay".
const FILLER = new Set(['also', 'then', 'to', 'i', 'want', 'need', 'can', 'be', 'able']);
// A word that is a verb or a noun ("transfer", "email") reads as an action before one of these.
const DETERMINER = new Set([
  'a', 'an', 'the', 'my', 'our', 'your', 'their', 'his', 'her', 'its', 'it', 'them', 'this', 'that', 'these', 'those',
  'some', 'all', 'any', 'each', 'every', 'one', 'new', 'me', 'us',
]);

/**
 * "rename our account and set a limit" joins two actions; "the date and amount of each payment"
 * joins two nouns and stays quiet. A join counts when a verb that is rarely a noun follows it, or
 * when a verb that can also be a noun follows it and has an object ("transfer my savings") or
 * another verb just before the join ("search and filter"). Returns the words to point at.
 * One pass over the words, with a skip over at most a few fillers: linear.
 */
function joinsActions(means: string, verbs: string[], nounVerbs: string[]): string | null {
  const words = means
    .replace(/as well as/g, ' and ')
    .replace(/([&/])/g, ' $1 ')
    .split(' ')
    .map((w) => trimTo(w, WORD_CHAR))
    .filter((w) => w !== '');
  const isVerb = (w: string | undefined) => w !== undefined && (verbs.includes(w) || nounVerbs.includes(w));
  for (let i = 0; i < words.length; i++) {
    if (!JOIN.has(words[i])) continue;
    let j = i + 1;
    while (j < words.length && j < i + 8 && FILLER.has(words[j])) j++;
    const next = words[j];
    if (next === undefined) continue;
    const action =
      verbs.includes(next) || (nounVerbs.includes(next) && (DETERMINER.has(words[j + 1]) || isVerb(words[i - 1])));
    if (action) return `${words[i]} ${next}`;
  }
  return null;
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

// "so that yes", "so that it is good", "so that my life is nicer": nothing a team could act on.
const EMPTY_REASON = /^(?:yes|no|ok|okay|good|it helps|it works|i can do (?:it|this|that)|because|reasons?|n\/a)$/;
const OPINION_REASON =
  /^(?:it|this|that|i|we|they|life|things|everything|(?:my|our|the|their) [a-z]+(?: [a-z]+)?|[a-z]+)(?: is| are| am|'s|'m|'re| feels?| gets?| becomes?| will be| can be)(?: (?:much|very|really|so|more|all))? (?:good|better|best|great|nice|nicer|fine|ok|okay|cool|happy|happier|satisfied|easier|smooth|smoother|cleaner|perfect|convenient)$/;

function isWeakReason(ends: string): boolean {
  const e = ends.toLowerCase();
  return e.length <= 80 && (EMPTY_REASON.test(e) || OPINION_REASON.test(e));
}

// ", and I also want alerts" after the reason: a second request tacked on at the end.
const SECOND_WANT = /\b(?:and|plus|also|then) i (?:also )?(?:want|need|would like|wish)\b/;

// Roles that name no one in particular, and roles that build or run the product.
const ANYONE = new Set(['user', 'users', 'end user', 'end-user', 'person', 'human', 'someone', 'people', 'app user', 'website user']);
const BUILDERS = new Set([
  'developer', 'dev', 'programmer', 'software developer', 'engineer', 'software engineer', 'tester', 'system', 'the system',
  'database', 'server', 'app', 'website', 'product owner', 'business analyst', 'scrum master',
]);

function roleFinding(role: string): Finding | null {
  const r = role.toLowerCase();
  if (ANYONE.has(r)) return finding('role', role, `Say which ${/^(?:person|human|someone|people)$/.test(r) ? 'person' : 'user'}, such as a renter or a new customer.`);
  if (BUILDERS.has(r)) return finding('role', role, 'Name the person who gets the benefit, such as a customer or a branch employee.');
  return null;
}

function wordingFindings(story: string, means: string, ends: string | null): Finding[] {
  const out: Finding[] = [];
  const m = means.toLowerCase();
  // "24/7" and "12/31" are not alternatives, so blank the slash between digits.
  const forAtomic = m.replace(/(\d)\/(?=\d)/g, '$1 ');
  const forVague = ends ? `${m} ${ends.toLowerCase()}` : m;
  const wordsOf = (id: string) => getRule(id).words ?? [];

  const atomic = getRule('atomic');
  const second =
    joinsActions(forAtomic, atomic.words ?? [], atomic.nounVerbs ?? []) ??
    commaJoinsActions(m, atomic.commaVerbs ?? [], atomic.nounVerbs ?? []) ??
    (ends ? (SECOND_WANT.exec(ends.toLowerCase())?.[0].replace(/ i /, ' I ') ?? null) : null);
  if (second) out.push(finding('atomic', second));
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
  if (ends && isWeakReason(ends)) out.push(finding('weak-reason', ends));
  else if (ends && isCircularReason(means, ends)) out.push(finding('circular-reason'));
  return out;
}

/** Runs the structural rules. Rule text and severity come from content/rules.json. */
export function checkStory(text: string, opts: CheckOptions = {}): Finding[] {
  const typed = withoutLead(normalize(text));
  if (typed === '') return [finding('empty')];

  // Read past small typing slips, so the rules below judge the story that was meant.
  const { text: clean, slip } = readPastSlips(typed);
  const name = nameAsRole(typed);
  const parsed = parseStory(clean);
  const out: Finding[] = [];

  // an unfilled template gap such as "<role>" blocks, whatever else the story gets right.
  const gap = firstPlaceholder(clean);
  if (gap) out.push(finding('placeholder', gap));

  if (slip) out.push(finding('slip', slip.found, slip.meant));
  if (name) out.push(finding('name-as-role', name));
  const role = parsed.role ? roleFinding(parsed.role) : null;
  if (role) out.push(role);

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
