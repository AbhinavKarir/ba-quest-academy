/**
 * A short author-year label from an APA reference, for link text:
 * "Jeffries, 2001", "Cohn and Smith, 2004", "Lucassen et al., 2016", "Government of Ontario, n.d.".
 * Falls back to the first 40 characters when the reference has no "(year)" part.
 */
export function sourceLabel(apa: string): string {
  const m = apa.match(/^(.*?)\s*\((\d{4}[a-z]?|n\.d\.)[^)]*\)/)
  if (!m) return apa.slice(0, 40).trim()
  const authors = m[1].trim()
  const year = m[2]
  // Personal authors look like "Surname, A." or "Surname, A. B.", separated by commas and "&".
  const people = authors.split(/,?\s*&\s*|(?<=\.),\s+/).filter((part) => /^[^,]+, (?:[A-Z]\.(?:-[A-Z]\.)?\s?)+$/.test(part.trim()))
  if (people.length === 0) return `${authors.replace(/\.$/, '')}, ${year}`
  const surname = (s: string) => s.split(',')[0].trim()
  if (people.length === 1) return `${surname(people[0])}, ${year}`
  if (people.length === 2) return `${surname(people[0])} and ${surname(people[1])}, ${year}`
  return `${surname(people[0])} et al., ${year}`
}
