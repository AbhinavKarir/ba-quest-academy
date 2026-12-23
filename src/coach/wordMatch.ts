// Linear-time whole-word matching shared by the story and criteria checkers.

function isAlnum(c: string | undefined): boolean {
  return c !== undefined && /[a-z0-9]/.test(c);
}

/**
 * Finds whole-word occurrences of `phrase` in `text` (both lowercase).
 * A word boundary is only required on a side where the phrase begins or ends
 * with a letter or digit, so symbols like "&" and "/" match anywhere.
 * Uses indexOf scans only, so time is linear in the text length.
 */
function occurrences(text: string, phrase: string): number[] {
  const hits: number[] = [];
  const needLeft = isAlnum(phrase[0]);
  const needRight = isAlnum(phrase[phrase.length - 1]);
  let from = 0;
  for (;;) {
    const i = text.indexOf(phrase, from);
    if (i === -1) return hits;
    from = i + 1;
    if (needLeft && isAlnum(text[i - 1])) continue;
    if (needRight && isAlnum(text[i + phrase.length])) continue;
    hits.push(i);
  }
}

export function countWords(text: string, words: string[]): number {
  let n = 0;
  for (const w of words) n += occurrences(text, w).length;
  return n;
}

/** Distinct list words found in the text, in the order they appear. */
export function foundWords(text: string, words: string[]): string[] {
  const hits: { at: number; word: string }[] = [];
  for (const w of words) {
    const at = occurrences(text, w);
    if (at.length > 0) hits.push({ at: at[0], word: w });
  }
  return hits.sort((a, b) => a.at - b.at).map((h) => h.word);
}

/**
 * Drops characters that fail `keep` from both ends. A loop, not a regex: `[.]+$` rescans every run
 * of dots inside the text, which is slow on a long one.
 */
export function trimTo(text: string, keep: RegExp): string {
  let i = 0;
  let j = text.length;
  while (i < j && !keep.test(text[i])) i++;
  while (j > i && !keep.test(text[j - 1])) j--;
  return text.slice(i, j);
}
