// The online board's naming rules in one place. supabase/schema.sql applies the same rules in the
// database (the only real gate); the browser mirrors them so it can explain a refusal before asking.
// supabase/schema.test.ts checks this file against the database; src/ code mirrors this file.
import words from '../content/board-words.json' with { type: 'json' };

/** Points per finished item, equal to XP in src/progress/game.ts. The database keeps its own copy in items. */
export const BOARD_POINTS = Object.freeze({ task: 20, quiz: 30, expert: 10, challenge: 15, case: 40 });

export const BOARD_KINDS = Object.freeze(['task', 'quiz', 'expert', 'challenge', 'case']);

/** The id a finished item is sent with: a task is `levelId/taskId`, a quiz is its level id, the rest their own id. */
export const taskItemId = (levelId, taskId) => `${levelId}/${taskId}`;

/** The allow-list key for an item: `task:<levelId>/<taskId>`, `quiz:<levelId>`, `expert:<id>`, `challenge:<id>`, `case:<id>`. */
export const itemKey = (kind, id) => `${kind}:${id}`;

export const NICKNAME_PATTERN = /^[A-Za-z0-9 _-]{3,20}$/;
export const CLASS_PATTERN = /^[A-Z0-9-]{3,24}$/;

const LOOK_ALIKES = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', '@': 'a', $: 's' };

/** Lower case, no spaces, dashes or underscores, look-alike digits and symbols mapped to letters. */
export function normaliseNickname(s) {
  return s
    .replace(/[ _-]/g, '')
    .toLowerCase()
    .replace(/[013457@$]/g, (c) => LOOK_ALIKES[c]);
}

/**
 * True when the key holds a word from `blocked` anywhere or is a word from `wholeOnly`. A word is
 * whole-only when it sits inside real first names or ordinary words (Harshita, Peacock, Scunthorpe).
 */
export function hasBlockedWord(key) {
  return words.blocked.some((w) => key.includes(w)) || words.wholeOnly.includes(key);
}

/**
 * A stricter key for the reserved-name check only (L4): rn reads as m, vv as w, cl as d, l and | as i,
 * so AbhlnavKarir, Admln, Aclmin and lIBA cannot imitate the owner, staff or the IIBA. Takes a normalised key.
 * Blocked words never use it, so real names such as Ilya, Carl and Arnav pass.
 */
export function strictKey(key) {
  return key.replace(/rn/g, 'm').replace(/vv/g, 'w').replace(/cl/g, 'd').replace(/[l|]/g, 'i');
}

/** True when the key, as it is or under the strict key, is a reserved name or starts with a reserved prefix. */
export function isReservedKey(key) {
  const strict = strictKey(key);
  return (
    words.reserved.some((w) => key === w || strict === strictKey(w)) ||
    words.reservedPrefixes.some((w) => key.startsWith(w) || strict.startsWith(strictKey(w)))
  );
}

/**
 * True when the key has a blocked word, is a reserved name, or starts with a name reserved as a
 * prefix (abhinav, admin, iiba, moderator), look-alike letters included for the reserved names.
 */
export function isBlockedKey(key) {
  return hasBlockedWord(key) || isReservedKey(key);
}

/** Trims spaces only (not tabs or other whitespace), as Postgres btrim(s, ' ') does. */
const trimSpaces = (s) => s.replace(/^ +| +$/g, '');

/** The nickname is trimmed of spaces first; it needs 3 to 20 allowed characters, 3 of them letters or digits. */
export function checkNickname(s) {
  if (typeof s !== 'string') return 'nickname-format';
  const nickname = trimSpaces(s);
  if (!NICKNAME_PATTERN.test(nickname)) return 'nickname-format';
  const key = normaliseNickname(nickname);
  if (key.length < 3) return 'nickname-format';
  return isBlockedKey(key) ? 'nickname-blocked' : 'ok';
}

/** A class code trimmed and upper-cased; empty means no class (null). */
export function normaliseClass(s) {
  const cls = typeof s === 'string' ? trimSpaces(s).toUpperCase() : '';
  return cls === '' ? null : cls;
}

/** Class codes use the blocked words (not the reserved names), matched the same way after normalising. */
export function checkClass(s) {
  const cls = normaliseClass(s);
  if (cls === null) return 'ok';
  if (!CLASS_PATTERN.test(cls)) return 'class-format';
  return hasBlockedWord(normaliseNickname(cls)) ? 'class-blocked' : 'ok';
}
