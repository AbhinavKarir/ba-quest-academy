/**
 * a template gap such as "<role>" or "<the event>". Angle brackets around 1 to 40
 * characters that start with a non-space and hold no other bracket or line break, so maths like
 * "5 < 10" or "balance > 100" is not read as a gap. Bounded, so linear.
 */
const PLACEHOLDER = /<[^<>\s][^<>\n]{0,39}>/;

/** The first template gap in the text, such as "<role>", or null when there is none. */
export function firstPlaceholder(text: string): string | null {
  return PLACEHOLDER.exec(text)?.[0] ?? null;
}
