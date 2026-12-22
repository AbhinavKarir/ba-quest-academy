const FORMAT = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Toronto',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** The calendar day in Toronto for an instant, as YYYY-MM-DD. */
export function torontoDay(now: Date): string {
  return FORMAT.format(now);
}

/** The calendar day before a YYYY-MM-DD string, as YYYY-MM-DD (no time zone or DST involved). */
export function previousDay(day: string): string {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d - 1)).toISOString().slice(0, 10);
}
