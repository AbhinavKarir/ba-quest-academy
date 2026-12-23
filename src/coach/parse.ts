import { normalize } from './normalize';
import type { ParsedStory } from './types';

const ROLE_START = /^as (?:an?|the) /i;
// What people paste in front of a story: quotes, a list marker, "User story:" or "Story 2:".
// Each pattern is anchored with bounded repeats, so linear.
const LEADS = [/^["'*_\s]{1,6}/, /^(?:[-\u2022]|\d{1,3}[.)])\s+/, /^(?:user )?story(?: ?\d{1,3})?\s?[:.-]\s*/i];
// Single flat alternations, no nested quantifiers.
const MEANS_MARK = / i(?: want| can| need| wish| would like| would love|'d like|'d love) /i;
const ENDS_MARK = /(?:, | )so that(?: |$)/i;
// "so I can ...", "so we ...": a reason without "that" (gentler wording finding).
const SO_MARK = /(?:, | )so (?:i|we|my|our) /i;
// "in order to avoid a fee", "because I travel": a reason in other words (the same gentle finding).
const OTHER_REASON = /(?:, | )(?:in order to|because) /i;
// "I want my team to log their hours": someone else does the action. "access to my file" has none.
const OTHERS_ACT = /^(?!(?:access|a link|the link) )[a-z'-]{1,30}(?: [a-z'-]{1,30}){0,5} to [a-z]{2}/i;

function isTrim(c: string): boolean {
  return c === ' ' || c === '"' || c === '*' || c === ',' || c === '.' || c === '\t' || c === '\n';
}

// Linear-time trim of whitespace, commas and periods from both ends (no regex).
function clean(s: string): string | null {
  let i = 0;
  let j = s.length;
  while (i < j && isTrim(s[i])) i++;
  while (j > i && isTrim(s[j - 1])) j--;
  return i === j ? null : s.slice(i, j);
}

// Words that cannot make a reason on their own: "so that I", "so that I can", "so that we".
const STUB_WORDS = new Set(['i', 'we', 'you', 'they', 'it', 'my', 'our', 'can', 'could', 'will', 'would', 'may', 'am', 'be', 'do', 'not', 'to']);

/** True when the reason has no word outside STUB_WORDS (case-insensitive, punctuation stripped). */
function isStub(ends: string): boolean {
  return ends
    .toLowerCase()
    .split(' ')
    .map((w) => w.replace(/[^\p{L}\p{N}'-]/gu, ''))
    .every((w) => w === '' || STUB_WORDS.has(w));
}

/** The story without a pasted lead such as a quote mark, "1.", a dash or "User story:". */
export function withoutLead(text: string): string {
  let s = text;
  // Two passes cover pairs such as `- "As a` and `1. User story: As a`.
  for (let pass = 0; pass < 2; pass++) for (const lead of LEADS) s = s.replace(lead, '');
  return s;
}

function emptyParse(raw: string): ParsedStory {
  return { raw, role: null, means: null, ends: null, endsKind: null, templateMatched: false, meansAction: false };
}

/**
 * Parses "As a <role>, I want/can/need/wish/would like <means>, so that <ends>".
 * "As the", "I'd like" and a pasted lead ("1.", "User story:", quotes) are read the same way.
 * The means opener is searched for only before the first "so that", so an
 * "I can" inside the reason is never taken as the means, and a role can
 * never contain "so that". "so I can ..." (no "that") also counts as the
 * reason, with endsKind 'so', so the coach can suggest the standard wording. Uses first-match searches instead of nested/lazy
 * capture groups so long input cannot cause catastrophic backtracking.
 */
export function parseStory(text: string): ParsedStory {
  const raw = text;
  const s = withoutLead(normalize(text));

  const start = ROLE_START.exec(s);
  if (!start) return emptyParse(raw);
  const afterRole = s.slice(start[0].length);

  // The reason starts at the earlier of "so that" and "so I/we/my/our".
  const thatMatch = ENDS_MARK.exec(afterRole);
  const soMatch = SO_MARK.exec(afterRole);
  let head = afterRole;
  let ends: string | null = null;
  let endsKind: ParsedStory['endsKind'] = null;
  if (thatMatch && (!soMatch || thatMatch.index <= soMatch.index)) {
    head = afterRole.slice(0, thatMatch.index);
    ends = clean(afterRole.slice(thatMatch.index + thatMatch[0].length));
    endsKind = 'so-that';
  } else if (soMatch) {
    head = afterRole.slice(0, soMatch.index);
    // Keep the pronoun: skip the separator (", " or " ") and "so ".
    const sep = soMatch[0].startsWith(',') ? 2 : 1;
    ends = clean(afterRole.slice(soMatch.index + sep + 3));
    endsKind = 'so';
  } else {
    const other = OTHER_REASON.exec(afterRole);
    if (other) {
      head = afterRole.slice(0, other.index);
      ends = clean(afterRole.slice(other.index + other[0].length));
      endsKind = 'so';
    }
  }
  // A stub reason ("so that I", "so I can") is a reason not written yet: treat it as missing.
  // Not a word-count limit: a real short reason such as "fraud stops" stays.
  if (ends !== null && isStub(ends)) {
    ends = null;
    endsKind = null;
  }

  // Padded with one space each side so the opener can sit at either edge of head.
  const mark = MEANS_MARK.exec(` ${head} `);
  if (!mark) return emptyParse(raw);
  // The search string has a one-char prefix, so the match starts at mark.index - 1 in head.
  const roleEnd = mark.index - 1;
  const role = clean(head.slice(0, roleEnd));
  if (!role) return emptyParse(raw);

  const body = head.slice(roleEnd + mark[0].length);
  const hasTo = /^to /i.test(body);
  const means = clean(hasTo ? body.slice(3) : body);
  if (!means) return emptyParse(raw);

  // An action follows "I can", or "I want/need/would like to", or "I want my team to".
  const opener = mark[0].trim().toLowerCase();
  const meansAction = opener === 'i can' || hasTo || OTHERS_ACT.test(body);

  return { raw, role, means, ends, endsKind, templateMatched: true, meansAction };
}
