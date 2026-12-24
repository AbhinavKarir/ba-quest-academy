import { z } from 'zod';
// Type-only import: LabStory lives in exportStory.ts (which imports nothing from progress), so there is no cycle.
import type { LabStory } from '../zones/practice/exportStory';

export type Progress = {
  version: 1;
  xp: number;
  completedLevels: string[];
  badges: string[];
  streak: { count: number; lastDay: string | null };
  labBacklog: string[];
  labStories: LabStory[];
  /** `on` is the master switch; music and effects each have their own switch and volume. */
  sound: { on: boolean; musicOn: boolean; effectsOn: boolean; music: number; effects: number };
  /** Per-level progress by level id. */
  levels: Record<string, { tasksDone: string[]; quizPassed: boolean }>;
  /** Expert mode item ids answered correctly. */
  expertDone: string[];
  /** Challenge ids passed (XP once each). */
  challengesDone: string[];
  /** Case study ids passed (XP once each). */
  casesDone: string[];
  /** Unsaved writing kept between visits, by editor key, e.g. "lab" or "task:the-card:t1". */
  drafts: Record<string, { story: string; criteria: string }>;
};

export const PROGRESS_KEY = 'bqa.progress.v1';

/** Sound is on for a new visitor (it starts on their first click or key press). */
export const DEFAULT_SOUND: Progress['sound'] = { on: true, musicOn: true, effectsOn: true, music: 0.4, effects: 0.6 };

export const ProgressSchema = z.object({
  version: z.literal(1),
  xp: z.number().finite(),
  completedLevels: z.array(z.string()),
  badges: z.array(z.string()),
  streak: z.object({ count: z.number().finite(), lastDay: z.string().nullable() }),
  labBacklog: z.array(z.string()),
  // default([]) keeps older saved v1 data (without labStories) loadable
  labStories: z
    .array(
      z.object({
        story: z.string(),
        criteria: z.string(),
        priority: z.enum(['Must', 'Should', 'Could', "Won't"]),
      }),
    )
    .default([])
    // a malformed value must not wipe the rest of the save
    .catch([]),
  // default keeps older saved v1 data (without sound) loadable; volumes clamp to 0-1
  sound: z
    .object({
      on: z.boolean(),
      musicOn: z.boolean().optional(),
      effectsOn: z.boolean().optional(),
      music: z.number().finite().transform((v) => Math.min(1, Math.max(0, v))),
      effects: z.number().finite().transform((v) => Math.min(1, Math.max(0, v))),
    })
    // Saves without the separate switches were made before the site had any sound files, so their
    // `on` was never a real choice: they get the default.
    .transform((s) => ({
      ...s,
      on: s.musicOn === undefined ? DEFAULT_SOUND.on : s.on,
      musicOn: s.musicOn ?? true,
      effectsOn: s.effectsOn ?? true,
    }))
    .default(DEFAULT_SOUND)
    // a malformed value (null, wrong shape) must not wipe the rest of the save
    .catch(DEFAULT_SOUND),
  // default keeps older saved v1 data loadable; a malformed value must not wipe the save
  levels: z
    .record(z.string(), z.object({ tasksDone: z.array(z.string()), quizPassed: z.boolean() }))
    .default({})
    .catch({}),
  expertDone: z.array(z.string()).default([]).catch([]),
  challengesDone: z.array(z.string()).default([]).catch([]),
  casesDone: z.array(z.string()).default([]).catch([]),
  // default keeps older saves loadable; a malformed value drops the drafts, not the save
  drafts: z
    .record(z.string(), z.object({ story: z.string(), criteria: z.string() }))
    .default({})
    .catch({}),
});

export function defaultProgress(): Progress {
  return {
    version: 1,
    xp: 0,
    completedLevels: [],
    badges: [],
    streak: { count: 0, lastDay: null },
    labBacklog: [],
    labStories: [],
    sound: { ...DEFAULT_SOUND },
    levels: {},
    expertDone: [],
    challengesDone: [],
    casesDone: [],
    drafts: {},
  };
}

/** Last saved copy, used when localStorage is unavailable or full. */
let memory: Progress | null = null;

function clone(p: Progress): Progress {
  return JSON.parse(JSON.stringify(p)) as Progress;
}

/** Test-only: forget the in-memory fallback copy. */
export function __resetProgressMemoryForTests(): void {
  memory = null;
}

export function loadProgress(): Progress {
  try {
    const raw = localStorage.getItem(PROGRESS_KEY);
    if (raw !== null) {
      const parsed = ProgressSchema.safeParse(JSON.parse(raw));
      if (parsed.success) return parsed.data;
    }
  } catch {
    // storage unavailable or JSON invalid: fall through
  }
  return memory ? clone(memory) : defaultProgress();
}

export function saveProgress(p: Progress): void {
  let copy: Progress;
  try {
    copy = clone(p);
  } catch {
    return;
  }
  try {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(p));
    memory = null; // storage is the source of truth while it works
  } catch {
    // quota or security error: the in-memory copy keeps the app working
    memory = copy;
  }
}
