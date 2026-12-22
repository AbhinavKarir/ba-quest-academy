import { checkClass, checkNickname, normaliseClass } from '../../leaderboard/nickname'

// The online board's words for each refusal, and the small helpers the join and rename forms share.

export const OFFLINE_COPY = "The board can’t be reached right now. Your progress is safe on this device."
export const SLOW_DOWN_COPY = 'Lots of scores at once. Yours will be added in a few minutes.'
export const GONE_COPY = "This device isn’t on the board any more."
export const NOT_THROUGH_COPY = "Your join didn’t go through. Choose a nickname and try again."
export const FORGOTTEN_COPY =
  'Forgotten on this device. Your nickname and scores stay on the board until the site owner removes them.'
export const NO_PLACE_WEEK_COPY = "Your place: not on this week’s board yet. Finish a task this week to get on it."
export const NO_PLACE_ALL_COPY = 'Your place: not on this board yet. Finish a task to get on it.'

const REASON_COPY: Record<string, string> = {
  'nickname-format': 'Use 3 to 20 letters, numbers, spaces, dashes or underscores.',
  'nickname-blocked': 'Choose a different nickname.',
  'nickname-taken': 'That nickname is taken. Try another.',
  'class-format': 'Class codes use 3 to 24 letters, numbers and dashes, like YORKVILLE-W27.',
  'class-blocked': 'Choose a different class code.',
  busy: 'Lots of people are joining right now. Try again in a minute.',
  offline: OFFLINE_COPY,
  storage: "This browser isn’t saving data, so you can’t join from it.",
  // Only a rename can be told to slow down: at most 3 changes in any 24 hours.
  'slow-down': 'You can change your nickname or class 3 times in 24 hours. Try again later.',
}

/** What the learner reads for a refusal. Anything unexpected reads as "can't be reached". */
export const reasonCopy = (reason: string): string => REASON_COPY[reason] ?? OFFLINE_COPY

export type NameErrors = { nickname: string | null; cls: string | null; form: string | null }
export const NO_ERRORS: NameErrors = { nickname: null, cls: null, form: null }

/** Sorts a refusal onto the field it is about, or onto the form as a whole. */
export function errorsFor(reason: string): NameErrors {
  if (reason.startsWith('nickname-')) return { ...NO_ERRORS, nickname: reasonCopy(reason) }
  if (reason.startsWith('class-')) return { ...NO_ERRORS, cls: reasonCopy(reason) }
  return { ...NO_ERRORS, form: reasonCopy(reason) }
}

/** The checks the database makes, run first so a typing slip never needs the network. */
export function checkFields(nickname: string, cls: string): NameErrors {
  const n = checkNickname(nickname)
  const c = checkClass(cls)
  return { nickname: n === 'ok' ? null : reasonCopy(n), cls: c === 'ok' ? null : reasonCopy(c), form: null }
}

/** Trims spaces off the nickname (as the database does). */
export const cleanNickname = (s: string) => s.replace(/^ +| +$/g, '')
/** Upper case, trimmed; an empty class code means no class. */
export const cleanClass = (s: string) => normaliseClass(s)

/** Nicknames are unique ignoring case (and look-alikes), so a case-blind match is the learner's own row. */
export const isMe = (nickname: string, me: string | null) => me !== null && nickname.toLowerCase() === me.toLowerCase()

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

/** "2026-12-21" to "21 December 2026", built by hand like Home's Last updated, so no locale can change it. */
export function formatDay(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number)
  return `${d} ${MONTHS[m - 1]} ${y}`
}
