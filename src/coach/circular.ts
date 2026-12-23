/**
 * Parked item 4a: a reason that only repeats the want ("I want to lock my card, so that my card is
 * locked"). Both parts are cut down to content words (lowercase, stop words removed, a light stem
 * of -ed, -ing and -s), then the reason counts as circular when at least 60% of its content words
 * are already in the want and it adds no new one ("see my credit score, so that I can improve
 * my credit score" adds "improve", which is a real reason). A heuristic, so the rule is only a hint.
 * Splits and set lookups only: linear in the text length.
 */

// Function words, pronouns, helpers and light verbs that carry no need of their own.
const STOP = new Set([
  'a', 'an', 'the', 'this', 'that', 'these', 'those', 'some', 'any', 'each', 'every', 'all',
  'i', 'me', 'my', 'mine', 'we', 'us', 'our', 'ours', 'you', 'your', 'it', 'its', 'they', 'them', 'their',
  'he', 'she', 'his', 'her',
  'am', 'is', 'are', 'was', 'were', 'be', 'been', 'being', 'do', 'does', 'did', 'have', 'has', 'had',
  'can', 'cannot', 'could', 'will', 'would', 'shall', 'should', 'may', 'might', 'must',
  'get', 'gets', 'got', 'make', 'makes', 'able', 'want', 'need', 'like',
  'to', 'of', 'in', 'on', 'at', 'by', 'for', 'from', 'with', 'into', 'onto', 'about', 'so', 'as',
  'and', 'or', 'but', 'if', 'then', 'than', 'when', 'while', 'not', 'no', 'more', 'also', 'just',
]);

// Different words for the same act, so "view my orders, so that I can see my orders" counts as a
// repeat. Keys and values are stems.
const SAME: Record<string, string> = {
  view: 'see', look: 'see', check: 'see', know: 'see', display: 'see', show: 'see',
  purchas: 'buy', payment: 'pay', delet: 'remov', fix: 'repair', begin: 'start', receiv: 'obtain', book: 'reserv',
};

const MIN_SHARE = 0.6;
// one new content word makes a real reason, so a circular one adds none.
const MAX_NEW = 0;

/** "locked" and "locking" become "lock", "alerts" becomes "alert", "save" and "saving" become "sav". */
export function stem(word: string): string {
  let w = word;
  let cut = 0;
  if (w.length > 5 && w.endsWith('ing')) cut = 3;
  else if (w.length > 4 && w.endsWith('ed')) cut = 2;
  else if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) cut = 1;
  w = w.slice(0, w.length - cut);
  // "stopped" -> "stopp" -> "stop" (only after a cut, so "address" keeps its "ss").
  if (cut > 1 && w.length > 3 && w[w.length - 1] === w[w.length - 2] && !/[aeiou]/.test(w[w.length - 1])) {
    w = w.slice(0, -1);
  }
  // "save" -> "sav", so it meets "saving" -> "sav".
  if (w.length > 3 && w.endsWith('e')) w = w.slice(0, -1);
  return w;
}

export function contentWords(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9']+/)
    .map((w) => w.replace(/'s$|'/g, ''))
    .filter((w) => w !== '' && !STOP.has(w))
    .map(stem)
    .map((w) => SAME[w] ?? w);
}

/** True when the reason mostly restates the want. A reason with no content words is left alone. */
export function isCircularReason(means: string, ends: string): boolean {
  const want = new Set(contentWords(means));
  const reason = contentWords(ends);
  if (reason.length === 0) return false;
  const shared = reason.filter((w) => want.has(w)).length;
  const fresh = new Set(reason.filter((w) => !want.has(w))).size;
  return shared / reason.length >= MIN_SHARE && fresh <= MAX_NEW;
}
