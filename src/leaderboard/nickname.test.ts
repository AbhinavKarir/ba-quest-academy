import { describe, expect, it } from 'vitest'
import * as reference from '../../scripts/board-keys.mjs'
import words from '../../content/board-words.json'
import { FIRST_NAMES, MUST_BLOCK, MUST_PASS } from './fixtures/word-filter-cases'
import { checkClass, checkNickname, normaliseClass, normaliseNickname, strictKey } from './nickname'

// scripts/board-keys.mjs is checked against the database in supabase/schema.test.ts (which also runs
// these TS functions against the SQL ones), so matching it here keeps the browser in step with both.
const nicknames = [
  'Sam Lee', 'SAM_LEE', 's-a-m 1 3 4 5 7', 'H4ck3r_007', 'Ab', '  Padded  ', 'Zoë Smith', 'bad!name', 'a b',
  'Sh1t Lord', 'ad-min', 'Admin Fan', 'Abhinav K', 'AbhinavK', 'Admin1', 'Badminton', 'iiba-pro', 'fag', 'Classy Sam',
  'x'.repeat(20), 'x'.repeat(21), 'Moderator', 'Mod', 'Moderat0r X', 'Abhinav Karir', '', '   ', '\tTabbed', 'Trailing \n',
  '@$ sm1th', 'NULL', 'Undefined', 'C1aude', 'a-_', 'ab_', 'abc', '5am Lee', 'Pen1s', 'Scunthorpe', 'Cocktail', 'Dickens',
  'Peacock Fan', 'Ass Kicker', 'Grass Snake', 'Mr. Smith', 'Ann\u00a0Lee', "O'Brien",
  'AbhlnavKarir', 'Admln', 'lIBA', 'Liba', 'Adrnin', 'NuIl', 'Rnod', 'Ilya', 'Carl', 'Arnav', 'Kirill', 'Vivek', 'Vvv Admin',
  'Aclmin', 'Clara', 'Claude', 'Cclmin', 'Acll',
]
const classes = [
  'yorkville-w27', ' Class-A ', 'ab', 'CLASS_1', 'École-1', 'SH1T-CLASS', 'FAG', '', '   ', 'x'.repeat(24), 'x'.repeat(25),
  'admin-class', 'MOD', 'a b c', '\tCLASS',
]

describe('nickname rules match scripts/board-keys.mjs', () => {
  it.each(nicknames)('nickname %j', (s) => {
    expect(normaliseNickname(s)).toBe(reference.normaliseNickname(s))
    expect(strictKey(normaliseNickname(s))).toBe(reference.strictKey(reference.normaliseNickname(s)))
    expect(checkNickname(s)).toBe(reference.checkNickname(s))
  })

  it.each(classes)('class code %j', (s) => {
    expect(normaliseClass(s)).toBe(reference.normaliseClass(s))
    expect(checkClass(s)).toBe(reference.checkClass(s))
  })
})

describe('checkNickname', () => {
  it('accepts a plain nickname and explains the two kinds of refusal', () => {
    expect(checkNickname('Story Writer 7')).toBe('ok')
    expect(checkNickname('no')).toBe('nickname-format')
    expect(checkNickname('a_-_b')).toBe('nickname-format')
    expect(checkNickname('Admin Fan')).toBe('nickname-blocked')
    expect(checkNickname('IIBA Official')).toBe('nickname-blocked')
  })

  it('refuses reserved names imitated with look-alike letters (L4), and only reserved names', () => {
    for (const s of ['AbhlnavKarir', 'Admln', 'lIBA', 'Adrnin', 'NuIl', 'Rnoderator', 'Systern', 'Aclmin']) {
      expect(checkNickname(s), s).toBe('nickname-blocked')
    }
    for (const s of ['Ilya', 'Carl', 'Arnav', 'Kirill', 'Vivek', 'Lily', 'Bernard', 'Clara', 'Claude']) {
      expect(checkNickname(s), s).toBe('ok')
    }
    expect(strictKey('abhlnavkarir')).toBe('abhinavkarir')
    expect(strictKey('adrnin')).toBe('admin')
    expect(strictKey('vvvx|')).toBe('wvxi')
    expect(strictKey('aclmin')).toBe('admin')
    expect(strictKey('clara')).toBe('dara')
  })

  it('treats a non-string as a format problem', () => {
    expect(checkNickname(undefined as unknown as string)).toBe('nickname-format')
  })
})

describe('the word filter and real names', () => {
  const blockedWords = [...words.blocked, ...words.wholeOnly]
  /**
   * A name may be refused only when its key is exactly a blocked word or a reserved name (or starts
   * with a reserved prefix), as it is or under the strict look-alike key (L4).
   */
  const reservedAs = (key: string) =>
    words.reserved.includes(key) || words.reservedPrefixes.some((w) => key.startsWith(w))
  const mayBeRefused = (key: string) =>
    blockedWords.includes(key) ||
    reservedAs(key) ||
    words.reserved.some((w) => strictKey(w) === strictKey(key)) ||
    words.reservedPrefixes.some((w) => strictKey(key).startsWith(strictKey(w)))

  it('checks at least 1,000 first names', () => {
    expect(FIRST_NAMES.length).toBeGreaterThanOrEqual(1000)
  })

  it('lets every first name through unless it is exactly a blocked word or a reserved name', () => {
    const refused = FIRST_NAMES.filter((n) => checkNickname(n) !== 'ok' && !mayBeRefused(normaliseNickname(n)))
    expect(refused).toEqual([])
  })

  it('costs only Liba (the same key as lIBA) among the first names for the strict reserved key (L4)', () => {
    const lookAlikeOnly = FIRST_NAMES.filter(
      (n) => checkNickname(n) !== 'ok' && !blockedWords.includes(normaliseNickname(n)) && !reservedAs(normaliseNickname(n)),
    )
    expect(lookAlikeOnly).toEqual(['Liba'])
  })

  it('agrees with scripts/board-keys.mjs on every first name', () => {
    const differ = FIRST_NAMES.filter((n) => checkNickname(n) !== reference.checkNickname(n))
    expect(differ).toEqual([])
  })

  it('matches inside a nickname only the words no first name contains', () => {
    for (const w of words.blocked) {
      const hits = FIRST_NAMES.filter((n) => normaliseNickname(n) !== w && normaliseNickname(n).includes(w))
      expect(hits, w).toEqual([])
    }
  })

  it.each(MUST_PASS)('lets %j through', (s) => {
    expect(checkNickname(s)).toBe('ok')
    expect(reference.checkNickname(s)).toBe('ok')
  })

  it.each(MUST_BLOCK)('still blocks %j', (s) => {
    expect(checkNickname(s)).toBe('nickname-blocked')
    expect(reference.checkNickname(s)).toBe('nickname-blocked')
  })

  it('blocks every blocked word as a whole nickname and as a class code', () => {
    for (const w of blockedWords.filter((x) => x.length >= 3)) {
      expect(checkNickname(w), w).toBe('nickname-blocked')
      expect(checkClass(w), w).toBe('class-blocked')
      expect(reference.checkClass(w), w).toBe('class-blocked')
    }
  })

  it('blocks a whole-only word just as itself, and a substring word anywhere in the key', () => {
    expect(checkNickname('Shit')).toBe('nickname-blocked')
    expect(checkNickname('Harshita')).toBe('ok')
    expect(checkNickname('Big Fuck Up')).toBe('nickname-blocked')
    expect(checkClass('PEACOCK-1')).toBe('ok')
    expect(checkClass('FUCK-CLASS')).toBe('class-blocked')
  })
})

describe('normaliseClass', () => {
  it('trims spaces, upper-cases and turns empty into null', () => {
    expect(normaliseClass(' yorkville-w27 ')).toBe('YORKVILLE-W27')
    expect(normaliseClass('   ')).toBeNull()
    expect(normaliseClass(undefined)).toBeNull()
    expect(normaliseClass(null)).toBeNull()
  })
})
