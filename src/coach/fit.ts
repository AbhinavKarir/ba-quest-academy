import { finding } from './finding';
import { foldQuotes, normalize } from './normalize';
import { passes } from './summary';
import { foundWords } from './wordMatch';
import type { Finding } from './types';

/**
 * One idea a task's answer has to touch, with the words that count as touching it. A word matches
 * whole; one that ends in "*" matches any word that starts with it ("borrow*" finds "borrowing").
 * The first two words are shown to the learner, so they are plain ones.
 */
export type Idea = { idea: string; words: string[] };
/** The ideas a task expects in its story and in its criteria. */
export type Expect = { story: Idea[]; criteria?: Idea[] };

/** True when the text uses any of the idea's words. indexOf scans only, so linear. */
export function mentions(text: string, { words }: Idea): boolean {
  const t = normalize(text).toLowerCase();
  const whole = words.filter((w) => !w.endsWith('*')).map(foldQuotes);
  if (foundWords(t, whole).length > 0) return true;
  const padded = ` ${t.replace(/[^\p{L}\p{N}]+/gu, ' ')}`;
  return words.some((w) => w.endsWith('*') && padded.includes(` ${w.slice(0, -1)}`));
}

/**
 * Checks that an answer is about the task, not only the right shape. It reads for a main idea, not
 * for sense: a story can pass here and still be a poor one. It stays quiet until the text has nothing
 * else to fix, so a half-written story gets one piece of advice at a time.
 */
export function checkFit(text: string, ideas: readonly Idea[] | undefined, others: Finding[], gate: readonly string[] = []): Finding[] {
  if (!ideas || text.trim() === '' || !passes(others, gate)) return [];
  const missing = ideas.find((idea) => !mentions(text, idea));
  if (!missing) return [];
  return [finding('off-task', missing.idea, `“${missing.words[0]}” or “${missing.words[1]}”`)];
}
