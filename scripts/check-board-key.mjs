// Refuses a board key that must never ship in the site's JavaScript: a Supabase secret
// key (sb_secret_...) or a legacy JWT whose role is not anon (the service_role key bypasses every
// rule in supabase/schema.sql). The deploy workflow runs this before the build with the key in KEY;
// src/leaderboard/config.ts applies the same rule at run time (src/leaderboard/config.test.ts checks
// that the two agree). An empty key passes: the board then stays switched off.
import { pathToFileURL } from 'node:url';

/** True for a key that is safe to publish: not a secret key, and a JWT only when its role is anon. */
export function isPublicBoardKey(key) {
  if (key.startsWith('sb_secret_')) return false;
  if (!key.startsWith('eyJ')) return true;
  try {
    const part = key.split('.')[1];
    if (!part) return false;
    const payload = JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));
    return typeof payload === 'object' && payload !== null && payload.role === 'anon';
  } catch {
    return false;
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const key = (process.env.KEY ?? '').trim();
  if (key !== '' && !isPublicBoardKey(key)) {
    // Never print the key itself.
    console.error('BOARD_KEY is a secret key (sb_secret_ or a JWT whose role is not anon). Use the publishable key.');
    process.exit(1);
  }
}
