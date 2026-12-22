import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  defaultProgress,
  loadProgress,
  saveProgress,
  PROGRESS_KEY,
  __resetProgressMemoryForTests,
} from './store';

beforeEach(() => {
  localStorage.clear();
  __resetProgressMemoryForTests();
});
afterEach(() => vi.restoreAllMocks());

describe('progress store', () => {
  it('uses the v1 key', () => expect(PROGRESS_KEY).toBe('bqa.progress.v1'));

  it('returns defaults when key is missing, as fresh objects', () => {
    const a = loadProgress();
    expect(a).toEqual(defaultProgress());
    a.badges.push('x');
    expect(loadProgress().badges).toEqual([]);
  });

  it('returns defaults on invalid JSON', () => {
    localStorage.setItem(PROGRESS_KEY, '{nope');
    expect(loadProgress()).toEqual(defaultProgress());
  });

  it('returns defaults on wrong shape or version', () => {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify({ ...defaultProgress(), version: 2 }));
    expect(loadProgress()).toEqual(defaultProgress());
    localStorage.setItem(PROGRESS_KEY, JSON.stringify({ version: 1, xp: 'a' }));
    expect(loadProgress()).toEqual(defaultProgress());
  });

  it('round-trips saved progress', () => {
    const p = { ...defaultProgress(), xp: 40, badges: ['b'], streak: { count: 2, lastDay: '2026-12-20' } };
    saveProgress(p);
    expect(loadProgress()).toEqual(p);
  });

  it('returns defaults when getItem throws', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('denied', 'SecurityError');
    });
    expect(loadProgress()).toEqual(defaultProgress());
  });

  it('swallows quota errors and keeps an in-memory copy', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });
    const p = { ...defaultProgress(), xp: 99 };
    expect(() => saveProgress(p)).not.toThrow();
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('unavailable');
    });
    expect(loadProgress().xp).toBe(99);
  });

  it('prefers the in-memory copy when storage has nothing after a failed save', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('full');
    });
    saveProgress({ ...defaultProgress(), xp: 5 });
    expect(loadProgress().xp).toBe(5);
  });

  it('does not return stale progress after storage is cleared', () => {
    saveProgress({ ...defaultProgress(), xp: 7 });
    localStorage.removeItem(PROGRESS_KEY);
    expect(loadProgress()).toEqual(defaultProgress());
  });

  it('does not return stale progress after storage is corrupted', () => {
    saveProgress({ ...defaultProgress(), xp: 7 });
    localStorage.setItem(PROGRESS_KEY, '{bad');
    expect(loadProgress()).toEqual(defaultProgress());
  });
});

describe('a malformed sound or labStories value does not wipe the save', () => {
  function saved(patch: Record<string, unknown>) {
    const p = { ...defaultProgress(), xp: 120, labBacklog: ['As a user, I want x, so that y.'], ...patch };
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(p));
  }

  it('sound: null keeps xp and backlog and falls back to the default sound', () => {
    saved({ sound: null });
    const p = loadProgress();
    expect(p.xp).toBe(120);
    expect(p.labBacklog).toEqual(['As a user, I want x, so that y.']);
    expect(p.sound).toEqual(defaultProgress().sound);
  });

  it('sound with the wrong shape keeps the rest of the save', () => {
    saved({ sound: { on: 'yes', music: 'loud' } });
    const p = loadProgress();
    expect(p.xp).toBe(120);
    expect(p.sound).toEqual(defaultProgress().sound);
  });

  it('labStories of the wrong type keeps the rest of the save', () => {
    saved({ labStories: 'nope' });
    const p = loadProgress();
    expect(p.xp).toBe(120);
    expect(p.labStories).toEqual([]);
  });
});

describe('labStories (R5)', () => {
  it('loads old v1 data that has no labStories as []', () => {
    const old = { ...defaultProgress(), labBacklog: ['a story'] } as Record<string, unknown>;
    delete old.labStories;
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(old));
    const p = loadProgress();
    expect(p.labStories).toEqual([]);
    expect(p.labBacklog).toEqual(['a story']);
  });

  it('round-trips labStories', () => {
    const p = defaultProgress();
    p.labStories = [{ story: 's', criteria: 'c', priority: 'Must' }];
    saveProgress(p);
    expect(loadProgress().labStories).toEqual(p.labStories);
  });
});

describe('levels and expertDone', () => {
  it('defaults are empty', () => {
    expect(defaultProgress().levels).toEqual({});
    expect(defaultProgress().expertDone).toEqual([]);
  });

  it('loads older saves without levels or expertDone using defaults', () => {
    const old = { ...defaultProgress(), xp: 50 } as Record<string, unknown>;
    delete old.levels;
    delete old.expertDone;
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(old));
    const p = loadProgress();
    expect(p.xp).toBe(50);
    expect(p.levels).toEqual({});
    expect(p.expertDone).toEqual([]);
  });

  it('levels: null keeps the rest of the save', () => {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify({ ...defaultProgress(), xp: 50, levels: null }));
    const p = loadProgress();
    expect(p.xp).toBe(50);
    expect(p.levels).toEqual({});
  });

  it('expertDone of the wrong type keeps the rest of the save', () => {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify({ ...defaultProgress(), xp: 50, expertDone: 'x' }));
    const p = loadProgress();
    expect(p.xp).toBe(50);
    expect(p.expertDone).toEqual([]);
  });

  it('round-trips levels and expertDone', () => {
    const p = defaultProgress();
    p.levels = { a: { tasksDone: ['t1'], quizPassed: true } };
    p.expertDone = ['e1'];
    saveProgress(p);
    const q = loadProgress();
    expect(q.levels).toEqual(p.levels);
    expect(q.expertDone).toEqual(['e1']);
  });
});

describe('challengesDone and casesDone', () => {
  it('defaults are empty', () => {
    expect(defaultProgress().challengesDone).toEqual([]);
    expect(defaultProgress().casesDone).toEqual([]);
  });

  it('loads older saves without the new fields', () => {
    const old = { ...defaultProgress(), xp: 50 } as Record<string, unknown>;
    delete old.challengesDone;
    delete old.casesDone;
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(old));
    const p = loadProgress();
    expect(p.xp).toBe(50);
    expect(p.challengesDone).toEqual([]);
    expect(p.casesDone).toEqual([]);
  });

  it('malformed fields keep the rest of the save', () => {
    localStorage.setItem(
      PROGRESS_KEY,
      JSON.stringify({ ...defaultProgress(), xp: 50, challengesDone: 'x', casesDone: [1, 2] }),
    );
    const p = loadProgress();
    expect(p.xp).toBe(50);
    expect(p.challengesDone).toEqual([]);
    expect(p.casesDone).toEqual([]);
  });

  it('round-trips both fields', () => {
    const p = defaultProgress();
    p.challengesDone = ['c1'];
    p.casesDone = ['k1'];
    saveProgress(p);
    const q = loadProgress();
    expect(q.challengesDone).toEqual(['c1']);
    expect(q.casesDone).toEqual(['k1']);
  });
});

describe('drafts', () => {
  it('defaults to no drafts', () => {
    expect(defaultProgress().drafts).toEqual({});
  });

  it('loads older saves without drafts using the default', () => {
    const old = { ...defaultProgress(), xp: 30 } as Record<string, unknown>;
    delete old.drafts;
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(old));
    const p = loadProgress();
    expect(p.xp).toBe(30);
    expect(p.drafts).toEqual({});
  });

  it('malformed drafts keep the rest of the save', () => {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify({ ...defaultProgress(), xp: 30, drafts: { a: 5 } }));
    const p = loadProgress();
    expect(p.xp).toBe(30);
    expect(p.drafts).toEqual({});
  });

  it('round-trips drafts', () => {
    const p = defaultProgress();
    p.drafts = { 'lab': { story: 'As a saver', criteria: '' } };
    saveProgress(p);
    expect(loadProgress().drafts).toEqual(p.drafts);
  });
});
