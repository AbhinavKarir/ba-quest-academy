/**
 * Brings the coach's first card into view after a Check, so the advice is never left below the fold
 * on a phone or a small laptop. "nearest" moves the page only as far as needed, which keeps the box
 * being fixed on screen where both fit. `summaryId` is the coach's summary line.
 */
export function showAdvice(summaryId: string): void {
  const summary = document.getElementById(summaryId);
  const target = summary?.parentElement?.querySelector('article') ?? summary;
  // Not every environment has scrollIntoView (tests run without it).
  target?.scrollIntoView?.({ block: 'nearest' });
}
