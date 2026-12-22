import { z } from 'zod';
import { parseWith, required, text } from './zoneShared';

export const SiteInfoSchema = z
  .object({
    name: text,
    linkedin: z.url({ protocol: /^https$/ }),
    email: z.email().nullable(),
    photo: text
      .refine((p) => p.startsWith('images/'), {
        message: 'must start with "images/"',
      })
      .nullable(),
    portfolio: z.url({ protocol: /^https$/ }),
    bio: z.array(text).min(1),
    scope: text,
    /** ISO date (YYYY-MM-DD) shown as "Last updated" on the entrance. */
    lastUpdated: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, { message: 'must be a date like 2026-12-21' })
      .refine(
        (d) => {
          const t = new Date(`${d}T00:00:00Z`)
          return !Number.isNaN(t.getTime()) && t.toISOString().startsWith(d)
        },
        { message: 'must be a real date' },
      ),
  })
  .strict();
export type SiteInfo = z.infer<typeof SiteInfoSchema>;

export function parseSite(data: unknown, key = 'content/site.json'): SiteInfo {
  return parseWith(SiteInfoSchema, data, key);
}

const siteFiles = import.meta.glob('/content/site.json', { eager: true, import: 'default' }) as Record<string, unknown>;

let siteCache: SiteInfo | undefined;

export function loadSite(): SiteInfo {
  siteCache ??= parseSite(required(siteFiles, 'site.json'));
  return siteCache;
}

/** The footer's and About page's "Send feedback by email" link: an email with the subject filled in. */
export function feedbackHref(email: string): string {
  return `mailto:${email}?subject=${encodeURIComponent('BA Quest Academy feedback')}`
}
