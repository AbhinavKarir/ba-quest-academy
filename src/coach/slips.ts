/**
 * Small slips in the fixed words of a story ("sothat", "I wnat", "As customer"). They used to come
 * back as "missing its reason" or "does not match the template", which sends the learner looking for
 * the wrong problem. The coach reads the story as it was meant and points at the slip instead.
 *
 * Every pattern is anchored or has bounded repeats, so each pass is linear.
 */
export type Slip = { found: string; meant: string };

const SLIPS: { find: RegExp; meant: string }[] = [
  { find: /\bso ?(?:taht|tht|thta|htat)\b/i, meant: 'so that' },
  { find: /\bsothat\b/i, meant: 'so that' },
  { find: /\bso, that\b/i, meant: 'so that' },
  { find: /\bi ?(?:wnat|watn|wamt|wnt|wantt)\b/i, meant: 'I want' },
  { find: /\biwant\b/i, meant: 'I want' },
  { find: /\bi want too (?=[a-z]+ (?:my|a|an|the|our|to|for)\b)/i, meant: 'I want to ' },
];

// "As customer, I want": a role with no "a", "an" or "the".
const BARE_ROLE = /^as (?!an? |the |my |our |one |some |i )([a-z][a-z'-]{0,29}(?: [a-z'-]{1,30}){0,4}),? i(?: |'d )/i;
// Roles people often capitalize. Any other single capitalized word there reads as a name.
const ROLE_NOUNS = new Set([
  'admin', 'buyer', 'cardholder', 'client', 'customer', 'driver', 'employee', 'holder', 'manager', 'member', 'nurse',
  'owner', 'parent', 'patient', 'renter', 'saver', 'seller', 'shopper', 'student', 'teacher', 'tenant', 'traveler',
  'traveller', 'user',
]);

/** "a" or "an" for a role, by its first letter (good enough for one suggestion). */
const article = (role: string) => (/^[aeiou]/i.test(role) && !/^(?:uni|use|eu|one)/i.test(role) ? 'an' : 'a');

/** The name in "As Priya, I want ...", or null. A story typed all in capitals is not read as a name. */
export function nameAsRole(story: string): string | null {
  const role = BARE_ROLE.exec(story)?.[1];
  if (!role || role.includes(' ') || story === story.toUpperCase()) return null;
  return /^[A-Z][a-z]/.test(role) && !ROLE_NOUNS.has(role.toLowerCase()) ? role : null;
}

/** The story as it was meant, with the first slip found, or the same text and null. */
export function readPastSlips(story: string): { text: string; slip: Slip | null } {
  let text = story.replace(/ ,/g, ',').replace(/,(?=[a-z])/gi, ', ');
  let slip: Slip | null = null;
  for (const { find, meant } of SLIPS) {
    const hit = find.exec(text);
    if (!hit) continue;
    slip ??= { found: hit[0].trim(), meant: meant.trim() };
    text = text.slice(0, hit.index) + meant + text.slice(hit.index + hit[0].length);
  }
  const role = BARE_ROLE.exec(text)?.[1];
  if (role) {
    const name = nameAsRole(text);
    // A name gets its own card, so it is only made readable here.
    if (!name) slip ??= { found: `As ${role}`, meant: `As ${article(role)} ${role}` };
    text = `As ${article(role)} ${text.slice(3)}`;
  }
  return { text, slip };
}
