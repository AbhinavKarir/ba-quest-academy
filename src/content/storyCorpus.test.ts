import { describe, expect, it } from 'vitest';
import { checkStory } from '../coach/checkStory';

/**
 * Parked item 4: the two newer hint rules (circular-reason, points-elsewhere) are heuristics, so
 * they are run over every story written anywhere in content/: level lessons, examples and tasks,
 * challenges, case model answers, templates' filled examples, interview sample answers, the glossary
 * and the rule examples. They must stay quiet on all of them, except the few stories written to
 * show exactly that defect (listed below with the reason). Fix the heuristic, not the content.
 */
const files = import.meta.glob('/content/**/*.json', { eager: true, import: 'default' }) as Record<string, unknown>;

function strings(node: unknown, path = ''): { path: string; value: string }[] {
  if (typeof node === 'string') return [{ path, value: node }];
  if (Array.isArray(node)) return node.flatMap((v, i) => strings(v, `${path}[${i}]`));
  if (node && typeof node === 'object') {
    return Object.entries(node).flatMap(([k, v]) => strings(v, path ? `${path}.${k}` : k));
  }
  return [];
}

// "As a ..." up to the end of its sentence (end punctuation before a space, a quote or the end).
const STORY = /\bAs an? [^\n]*?(?:[.?!](?=["'\s]|$)|$)/g;

const stories = Object.entries(files).flatMap(([file, data]) =>
  strings(data).flatMap(({ path, value }) =>
    [...value.matchAll(STORY)].map((m) => ({ where: `${file} ${path}`, story: m[0] })),
  ),
);

/** Stories written to show the defect the rule names: the rule is right to fire on these. */
const MEANT_TO_FIRE: Record<string, string[]> = {
  // Level 2 teaches the reason: its bad example and starter give a reason that repeats the want.
  'circular-reason': [
    'As a chequing account holder, I want to set a low-balance alert so I can get alerts.',
    'As a renter, I want to set a low-balance alert so I can get an alert.',
  ],
  'points-elsewhere': [],
};

describe('newer hint rules against every story in content/', () => {
  it('finds a good number of stories to check', () => {
    expect(stories.length).toBeGreaterThan(60);
  });

  it.each(Object.keys(MEANT_TO_FIRE))('%s fires on no content story except the ones written to show it', (ruleId) => {
    const fired = stories.filter(({ story }) => checkStory(story).some((f) => f.ruleId === ruleId));
    const unexpected = fired.filter(({ story }) => !MEANT_TO_FIRE[ruleId].includes(story));
    expect(unexpected.map((s) => `${s.where}: ${s.story}`)).toEqual([]);
    // The listed ones really are there and really fire, so the list cannot go stale.
    for (const story of MEANT_TO_FIRE[ruleId]) {
      expect(fired.map((s) => s.story), story).toContain(story);
    }
  });
});
