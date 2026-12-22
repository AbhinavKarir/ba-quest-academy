import type { ZodError } from 'zod';
import { ExpertSchema, LevelSchema, type Expert, type Level } from './levelSchema';
import type { Reference } from './schema';
import { loadReferences } from './load';
import { RULES } from '../coach/rules';

export type { Level, LevelTask, QuizQuestion, Expert, ExpertItem } from './levelSchema';

function pathOf(parts: PropertyKey[]): string {
  let path = '';
  for (const part of parts) {
    path += typeof part === 'number' ? `[${part}]` : path ? `.${String(part)}` : String(part);
  }
  return path;
}

/** Describes up to 5 Zod issues, one per line: `path message`. */
export function describeIssues(error: ZodError): string {
  return error.issues
    .slice(0, 5)
    .map((issue) => {
      const path = pathOf(issue.path);
      return path ? `${path} ${issue.message}` : issue.message;
    })
    .join('\n');
}

/** Glob keys start with "/"; messages and docs use the repo-relative form. */
export const shortKey = (key: string) => key.replace(/^\//, '');

export function parseLevels(files: Record<string, unknown>, refs: Reference[]): Level[] {
  const knownSources = new Set(refs.map((r) => r.id));
  const ruleIds = new Set(RULES.map((r) => r.id));
  const entries: { key: string; level: Level }[] = [];
  const ids = new Map<string, string>();
  const numbers = new Map<number, string>();

  for (const rawKey of Object.keys(files).sort()) {
    const key = shortKey(rawKey);
    const result = LevelSchema.safeParse(files[rawKey]);
    if (!result.success) throw new Error(`${key}: ${describeIssues(result.error)}`);
    const level = result.data;
    const source = level.research.sourceId;
    if (!knownSources.has(source)) {
      throw new Error(`${key}: research.sourceId "${source}" is not in references.json`);
    }
    level.lessonSources?.forEach((id, i) => {
      if (!knownSources.has(id)) {
        throw new Error(`${key}: lessonSources[${i}] "${id}" is not in references.json`);
      }
    });
    const rule = level.examples.bad.expectRule;
    if (!ruleIds.has(rule)) {
      throw new Error(`${key}: examples.bad.expectRule "${rule}" is not a coach rule id`);
    }
    level.tasks.forEach((task, i) => {
      task.mustClear?.forEach((id, j) => {
        if (!ruleIds.has(id)) {
          throw new Error(`${key}: tasks[${i}].mustClear[${j}] "${id}" is not a coach rule id`);
        }
      });
    });
    const sameId = ids.get(level.id);
    if (sameId) throw new Error(`${key}: duplicate id "${level.id}" (also in ${sameId})`);
    const sameN = numbers.get(level.n);
    if (sameN) throw new Error(`${key}: duplicate n ${level.n} (also in ${sameN})`);
    ids.set(level.id, key);
    numbers.set(level.n, key);
    entries.push({ key, level });
  }

  entries.sort((a, b) => a.level.n - b.level.n);
  entries.forEach(({ key, level }, i) => {
    if (level.n !== i + 1) {
      throw new Error(`${key}: gap in n, expected level ${i + 1} but found ${level.n}`);
    }
  });
  return entries.map((e) => e.level);
}

export function parseExpert(data: unknown, key = 'content/expert.json'): Expert {
  const result = ExpertSchema.safeParse(data);
  if (!result.success) throw new Error(`${key}: ${describeIssues(result.error)}`);
  return result.data;
}

/** Badge ids must be unique across all levels and the expert badge. */
export function validateBadges(levels: Level[], expert: Expert): void {
  const seen = new Set<string>();
  const ids = [...levels.map((l) => l.badge.id), expert.badge.id];
  for (const id of ids) {
    if (seen.has(id)) throw new Error(`duplicate badge id "${id}"`);
    seen.add(id);
  }
}

const levelFiles = import.meta.glob('/content/levels/*.json', {
  eager: true,
  import: 'default',
}) as Record<string, unknown>;

const expertFiles = import.meta.glob('/content/expert.json', {
  eager: true,
  import: 'default',
}) as Record<string, unknown>;

let levelsCache: Level[] | undefined;
let expertCache: Expert | undefined;

export function loadLevels(): Level[] {
  levelsCache ??= parseLevels(levelFiles, loadReferences());
  return levelsCache;
}

export function getLevel(id: string): Level | undefined {
  return loadLevels().find((l) => l.id === id);
}

export function loadExpert(): Expert {
  if (!expertCache) {
    const data = expertFiles['/content/expert.json'];
    if (data === undefined) throw new Error('content/expert.json is missing');
    expertCache = parseExpert(data);
  }
  return expertCache;
}
