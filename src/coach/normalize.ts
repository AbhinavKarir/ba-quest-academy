/**
 * Curly quotes to straight ones. The content uses typographic quotes and learners type straight ones,
 * so every comparison folds both to ASCII first and a curly or straight quote behaves the same.
 */
export function foldQuotes(text: string): string {
  return text.replace(/[\u2018\u2019\u201A\u201B]/g, "'").replace(/[\u201C\u201D\u201E\u201F]/g, '"');
}

/** Curly quotes/dashes to ASCII, collapse whitespace, trim. */
export function normalize(text: string): string {
  return foldQuotes(text)
    .replace(/[\u2010-\u2015\u2212]/g, '-')
    .replace(/\u00A0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
