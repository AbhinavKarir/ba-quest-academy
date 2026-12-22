/**
 * Copy rule shared by the content tests: scenarios stay fictional and generic, so real Canadian
 * banks, networks, products and regulators are not named. Names match as whole words, in any case
 * ("Rbc", "MasterCard" and "EQ bank" are flagged), except the names that are also ordinary words
 *: those match case-sensitively, so "Visa" is flagged and a "travel visa" is not.
 */
export const BANKS_AND_REGULATORS = [
  'RBC',
  'Royal Bank',
  'TD',
  'Toronto-Dominion',
  'BMO',
  'Bank of Montreal',
  'CIBC',
  'Imperial Bank',
  'Scotiabank',
  'Bank of Nova Scotia',
  'Desjardins',
  'Tangerine',
  'Simplii',
  'EQ Bank',
  'National Bank',
  'ATB',
  'HSBC',
  'Laurentian',
  'Wealthsimple',
  'Koho',
  'Visa',
  'Mastercard',
  'Interac',
  'OSFI',
  'PIPEDA',
  'FCAC',
] as const

/** Names that are also ordinary words ("a travel visa", "a tangerine"): matched case-sensitively. */
export const ORDINARY_WORD_NAMES = ['Visa', 'Tangerine', 'National Bank', 'Imperial Bank'] as const

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

function firstMatch(value: string, names: readonly string[], flags: string): { at: number; text: string } | null {
  if (names.length === 0) return null
  const m = new RegExp(`\\b(?:${names.map(escape).join('|')})\\b`, flags).exec(value)
  return m ? { at: m.index, text: m[0] } : null
}

/**
 * The first real name in `value`, or null. Whole words only. Names in `caseSensitive` must match
 * exactly; all others match in any case.
 */
export function findRealName(
  value: string,
  names: readonly string[],
  caseSensitive: readonly string[] = ORDINARY_WORD_NAMES,
): string | null {
  const exact = firstMatch(value, names.filter((n) => caseSensitive.includes(n)), '')
  const loose = firstMatch(value, names.filter((n) => !caseSensitive.includes(n)), 'i')
  const first = [exact, loose].filter((m) => m !== null).sort((a, b) => a.at - b.at)[0]
  return first?.text ?? null
}
