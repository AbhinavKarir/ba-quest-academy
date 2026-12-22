import { z, type RefinementCtx, type ZodType } from 'zod';
import { describeIssues } from './levels';

// Shared by the per-zone content modules (site, challenges, cases, toolkit). Each zone module keeps
// its own eager glob and schemas, so a lazy zone page pulls only its own content into its chunk.

export const text = z.string().min(1);
export const posInt = z.number().int().positive();
export const IdText = z.object({ id: text, text }).strict();

/** Adds an issue for every repeated value of `key` in `items`. */
export function checkUnique<T>(
  items: T[],
  key: (item: T) => string,
  path: string,
  what: string,
  ctx: RefinementCtx,
): void {
  const seen = new Set<string>();
  items.forEach((item, i) => {
    const k = key(item);
    if (seen.has(k)) {
      ctx.addIssue({ code: 'custom', path: [path, i], message: `is a duplicate ${what} "${k}"` });
    }
    seen.add(k);
  });
}

export function parseWith<T>(schema: ZodType<T>, data: unknown, key: string): T {
  const result = schema.safeParse(data);
  if (!result.success) throw new Error(`${key}: ${describeIssues(result.error)}`);
  return result.data;
}

export function checkSource(id: string | undefined, path: string, known: Set<string>, key: string): void {
  if (id !== undefined && !known.has(id)) {
    throw new Error(`${key}: ${path} "${id}" is not in references.json`);
  }
}

/** The parsed JSON for `content/<name>`, or an error naming the missing file. Exported so the guard stays tested. */
export function required(files: Record<string, unknown>, name: string): unknown {
  const data = files[`/content/${name}`];
  if (data === undefined) throw new Error(`content/${name} is missing`);
  return data;
}
