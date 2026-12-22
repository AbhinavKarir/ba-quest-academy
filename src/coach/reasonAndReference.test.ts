import { describe, expect, it } from 'vitest';
import { checkStory } from './checkStory';
import { getRule } from './rules';
import { passes } from './summary';

const OPTS = { template: 'connextra-with-ends' } as const;
const find = (t: string, id: string) => checkStory(t, OPTS).find((f) => f.ruleId === id);

describe('circular-reason (parked item 4a)', () => {
  it('is a hint with its own message and a source', () => {
    const r = getRule('circular-reason');
    expect(r.severity).toBe('hint');
    expect(r.message).toBe('Your reason repeats what you want. Say what it lets you do or protects you from.');
    expect(r.sourceId).toBe('lucassen2016');
  });

  it('fires when the reason restates the want', () => {
    for (const s of [
      'As a credit card holder, I want to lock my card, so that my card is locked.',
      'As a renter, I want to set a low-balance alert, so that I get low-balance alerts.',
      'As a customer, I want to download my statements, so that I can download statements.',
      'As a saver, I want to see my savings goal, so that I can see my goal.',
      'As a newcomer, I want to upload my ID, so that my ID is uploaded.',
    ]) {
      expect(find(s, 'circular-reason')?.severity, s).toBe('hint');
    }
  });

  it('stays quiet when the reason says what the want lets you do', () => {
    for (const s of [
      'As a credit card holder, I want to lock my card, so that no new purchases go through while I look for it.',
      'As a chequing account holder, I want to check my current balance, so that I know how much I can spend today.',
      'As a customer, I want to transfer funds to my savings account, so that I can save for a trip.',
      // Shares a word with the want, but adds new ones: a real reason.
      'As a card holder, I want to lock my card, so that my card cannot be used by a thief abroad.',
      // A reason with no content words of its own is left to the other reason rules.
      'As a customer, I want to view my bill, so that I can.',
      // one new content word is enough to make it a real reason.
      'As a member, I want to see my credit score, so that I can improve my credit score.',
      'As a member, I want to check my credit score each month, so that I can improve my credit score.',
      'As a saver, I want to track my savings goal, so that I can reach my savings goal.',
      "As a parent, I want to send money to my child's account, so that my child has money for school.",
      'As a card holder, I want to report my card stolen, so that my stolen card is cancelled.',
    ]) {
      expect(find(s, 'circular-reason'), s).toBeUndefined();
    }
  });

  it('never blocks a pass on its own', () => {
    const f = checkStory('As a credit card holder, I want to lock my card, so that my card is locked.', OPTS);
    expect(f.map((x) => x.ruleId)).toEqual(['circular-reason']);
    expect(passes(f)).toBe(true);
  });
});

describe('points-elsewhere (parked item 4b)', () => {
  it('is a hint with its own message and a source', () => {
    const r = getRule('points-elsewhere');
    expect(r.severity).toBe('hint');
    expect(r.message).toBe("Say the need in the story itself. A reference like a wireframe number won\u2019t make sense to everyone.");
    expect(r.sourceId).toBe('lucassen2016');
  });

  it('fires on a story that leans on an outside reference', () => {
    for (const s of [
      'As a customer, I want to update my address per wireframe, so that my cards reach my new home.',
      'As a customer, I want to update my address as per the design, so that my cards reach my new home.',
      'As a customer, I want to pay a bill as shown in the prototype, so that I avoid a late fee.',
      'As a customer, I want to pay a bill as discussed, so that I avoid a late fee.',
      'As a customer, I want to pay a bill per the spec, so that I avoid a late fee.',
      'As a customer, I want to pay a bill from screen 4, so that I avoid a late fee.',
      'As a customer, I want to pay a bill like wireframe #12, so that I avoid a late fee.',
      'As a customer, I want to pay a bill as in mockup 3, so that I avoid a late fee.',
      'As a customer, I want the payee list from Figma 2, so that I avoid a late fee.',
      'As a customer, I want to pay a bill, so that ticket 481 is closed.',
    ]) {
      expect(find(s, 'points-elsewhere')?.severity, s).toBe('hint');
    }
  });

  it('stays quiet on ordinary words that look like references', () => {
    for (const s of [
      'As a customer who uses a screen reader, I want to hear each field label, so that I can send money without help.',
      'As a customer, I want to see my last 4 payments on one screen, so that I can spot a mistake.',
      'As a customer, I want to discuss a dispute with an agent, so that I get my money back.',
      'As a customer, I want to pay a bill as personal as possible, so that I avoid a late fee.',
      'As a support agent, I want to see each open ticket for a client, so that I can reply in order.',
    ]) {
      expect(find(s, 'points-elsewhere'), s).toBeUndefined();
    }
  });

  it('stays quiet on numbers that are sizes, not references', () => {
    for (const s of [
      'As a customer with low vision, I want to zoom the screen 200% without losing text, so that I can read my statement.',
      'As a customer with low vision, I want the screen 2x larger, so that I can read my statement.',
      'As a customer with low vision, I want the screen 2 x larger, so that I can read my statement.',
    ]) {
      expect(find(s, 'points-elsewhere'), s).toBeUndefined();
    }
  });

  it('still fires when minimal fired for something else', () => {
    for (const s of [
      // minimal flags the bracketed date, not the screen number.
      'As a customer, I want to pay a bill (by Friday) from screen 4, so that I avoid a late fee.',
      // minimal flags the second sentence, not the reference.
      'As a customer, I want to update my address per wireframe, so that my cards reach me. It must be quick.',
    ]) {
      const ids = checkStory(s, OPTS).map((f) => f.ruleId);
      expect(ids, s).toContain('minimal');
      expect(ids, s).toContain('points-elsewhere');
    }
  });

  it('gives one card per defect: no second card when minimal already flags the reference', () => {
    for (const s of [
      'As a customer, I want to update my address (see wireframe 4), so that my cards reach me.',
      'As a customer, I want to update my address (wireframe 4), so that my cards reach me.',
      'As a customer, I want to update my address, see wireframe 4, so that my cards reach me.',
    ]) {
      const ids = checkStory(s, OPTS).map((f) => f.ruleId);
      expect(ids, s).toContain('minimal');
      expect(ids, s).not.toContain('points-elsewhere');
    }
  });

  it('never blocks a pass on its own', () => {
    const f = checkStory('As a customer, I want to pay a bill as discussed, so that I avoid a late fee.', OPTS);
    expect(f.map((x) => x.ruleId)).toEqual(['points-elsewhere']);
    expect(passes(f)).toBe(true);
  });
});
