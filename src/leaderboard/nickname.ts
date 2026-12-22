import words from '../../content/board-words.json'

// The online board's naming rules, mirrored from supabase/schema.sql (the only real gate) and
// scripts/board-keys.mjs, so the join form can explain a refusal before asking the server.
// Parity: src/leaderboard/nickname.test.ts (against board-keys.mjs) and supabase/schema.test.ts
// (against the SQL functions in PGlite) run the same cases through each.

export type NicknameCheck = 'ok' | 'nickname-format' | 'nickname-blocked'
export type ClassCheck = 'ok' | 'class-format' | 'class-blocked'

const NICKNAME_PATTERN = /^[A-Za-z0-9 _-]{3,20}$/
const CLASS_PATTERN = /^[A-Z0-9-]{3,24}$/

const LOOK_ALIKES: Record<string, string> = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', '@': 'a', $: 's' }

/** Postgres btrim(s, ' '): spaces only, not tabs or other whitespace. */
const trimSpaces = (s: string) => s.replace(/^ +| +$/g, '')

/** Lower case, no spaces, dashes or underscores, look-alike digits and symbols mapped to letters. */
export function normaliseNickname(s: string): string {
  return s
    .replace(/[ _-]/g, '')
    .toLowerCase()
    .replace(/[013457@$]/g, (c) => LOOK_ALIKES[c])
}

/**
 * A word from `blocked` anywhere in the key, or a word from `wholeOnly` as the whole key. A word is
 * whole-only when it sits inside real first names or ordinary words (Harshita, Peacock, Scunthorpe):
 *, checked by the tests against src/leaderboard/fixtures/first-names.json.
 */
const hasBlockedWord = (key: string) => words.blocked.some((w) => key.includes(w)) || words.wholeOnly.includes(key)

/**
 * A stricter key for the reserved-name check only (L4): rn reads as m, vv as w, cl as d, l and | as i,
 * so AbhlnavKarir, Admln, Aclmin and lIBA cannot imitate the owner, staff or the IIBA. Takes a normalised key.
 */
export function strictKey(key: string): string {
  return key.replace(/rn/g, 'm').replace(/vv/g, 'w').replace(/cl/g, 'd').replace(/[l|]/g, 'i')
}

/** A reserved name as the whole key or a reserved prefix at its start, as it is or under the strict key. */
const isReservedKey = (key: string) => {
  const strict = strictKey(key)
  return (
    words.reserved.some((w) => key === w || strict === strictKey(w)) ||
    words.reservedPrefixes.some((w) => key.startsWith(w) || strict.startsWith(strictKey(w)))
  )
}

/** Blocked words, reserved names as the whole key, and names reserved as a prefix (abhinav, admin, iiba, moderator). */
const isBlockedNickname = (key: string) => hasBlockedWord(key) || isReservedKey(key)

/** Trimmed of spaces, the nickname needs 3 to 20 allowed characters, 3 of them letters or digits, and no blocked word. */
export function checkNickname(s: string): NicknameCheck {
  if (typeof s !== 'string') return 'nickname-format'
  const nickname = trimSpaces(s)
  if (!NICKNAME_PATTERN.test(nickname)) return 'nickname-format'
  const key = normaliseNickname(nickname)
  if (key.length < 3) return 'nickname-format'
  return isBlockedNickname(key) ? 'nickname-blocked' : 'ok'
}

/** A class code trimmed of spaces and upper-cased; empty (or missing) means no class. */
export function normaliseClass(s: string | null | undefined): string | null {
  const cls = typeof s === 'string' ? trimSpaces(s).toUpperCase() : ''
  return cls === '' ? null : cls
}

/** Class codes: 3 to 24 of A-Z, 0-9 and dashes after normalising; blocked words apply, reserved names do not. */
export function checkClass(s: string | null | undefined): ClassCheck {
  const cls = normaliseClass(s)
  if (cls === null) return 'ok'
  if (!CLASS_PATTERN.test(cls)) return 'class-format'
  return hasBlockedWord(normaliseNickname(cls)) ? 'class-blocked' : 'ok'
}
