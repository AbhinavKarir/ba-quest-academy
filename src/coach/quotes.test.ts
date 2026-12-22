import { describe, expect, it } from 'vitest'
import { checkStory } from './checkStory'
import { checkCriteria } from './checkCriteria'
import { foldQuotes } from './normalize'
import { findRepeats } from '../zones/cases/evaluate'
import { loadGlossary, searchGlossary, type GlossaryTerm } from '../content/toolkit'

/** Learners type straight quotes, the content now uses curly ones: both must behave the same. */
const curl = (s: string) =>
  s
    .replace(/(^|[\s([])'/g, '$1\u2018')
    .replace(/'/g, '\u2019')
    .replace(/(^|[\s([])"/g, '$1\u201C')
    .replace(/"/g, '\u201D')

const STORIES = [
  "As a customer, I want to see my balance, so that I don't overspend.",
  "As a customer, I want a 'fast' and easy transfer screen",
  'As a newcomer, I want the "quick" view of my account\'s balance, so that I can plan.',
  "As a <role>, I want <action>, so that I can't forget.",
  "As a user, I want to rename our 'joint' account, set a limit so I can save money",
  "As a small business owner, I want to see this week's deposits in one list, so that I can match them to my invoices.",
]

const CRITERIA = [
  "Given I'm signed in, When I open \"Accounts\", Then I see each account's balance.",
  "- The screen is 'user-friendly'\n- It shouldn't be slow",
  "Given <the situation>, When I tap 'Send', Then the payee's name shows.",
]

describe('curly and straight quotes behave alike in the coach', () => {
  it('foldQuotes turns every curly quote into its straight form and leaves the rest alone', () => {
    expect(foldQuotes('\u2018a\u2019 \u201Cb\u201D \u201Ac\u201B \u201Ed\u201F')).toBe(`'a' "b" 'c' "d"`)
    expect(foldQuotes("it's \"plain\"")).toBe("it's \"plain\"")
  })

  for (const story of STORIES) {
    it(`checkStory: ${story}`, () => {
      expect(curl(story)).not.toBe(story)
      expect(checkStory(curl(story), { template: 'connextra-with-ends' })).toEqual(
        checkStory(story, { template: 'connextra-with-ends' }),
      )
    })
  }

  it('checkStory: a backlog duplicate is found whichever quotes either copy uses', () => {
    const s = "As a saver, I want to see this month's interest, so that I can compare accounts."
    expect(checkStory(curl(s), { backlog: [s] }).map((f) => f.ruleId)).toContain('unique')
    expect(checkStory(s, { backlog: [curl(s)] }).map((f) => f.ruleId)).toContain('unique')
  })

  for (const criteria of CRITERIA) {
    it(`checkCriteria: ${criteria.split('\n')[0]}`, () => {
      expect(checkCriteria(curl(criteria))).toEqual(checkCriteria(criteria))
    })
  }

  it('names vague words in curly quotes, as the rest of the copy does', () => {
    const f = checkStory("As a customer, I want a fast and easy transfer screen, so that I can pay my rent.").find(
      (x) => x.ruleId === 'unambiguous',
    )
    expect(f?.message).toMatch(/\u201Cfast\u201D, \u201Ceasy\u201D|\u201Ceasy\u201D, \u201Cfast\u201D/)
    expect(f?.message).not.toMatch(/["']/)
  })

  it('case studies: findRepeats treats a curly and a straight copy of a story as the same story', () => {
    const s = "As a customer, I want to see my bank's fees, so that I don't pay more than I expect."
    const blank = { criteria: '' }
    expect(findRepeats([{ story: s, ...blank }, { story: curl(s), ...blank }])).toEqual([{ story: 2, of: 1 }])
  })
})

describe('glossary search ignores the quote style', () => {
  const terms: GlossaryTerm[] = [
    { term: 'Guardrail', definition: 'A rule the team don\u2019t break.' },
    { term: 'Other', definition: 'Nothing to see.' },
  ]

  it('finds \u201Cdon\u2019t\u201D when the learner types "don\'t", and the other way round', () => {
    expect(searchGlossary(terms, "don't").map((t) => t.term)).toEqual(['Guardrail'])
    expect(searchGlossary([{ term: 'X', definition: "they don't" }], 'don\u2019t').map((t) => t.term)).toEqual(['X'])
  })

  it('shows every term for an empty query, and matches terms case-insensitively', () => {
    expect(searchGlossary(terms, '  ')).toHaveLength(2)
    expect(searchGlossary(terms, 'guard').map((t) => t.term)).toEqual(['Guardrail'])
  })

  it('finds the real MoSCoW entry by typing "won\'t"', () => {
    expect(searchGlossary(loadGlossary(), "won't").map((t) => t.term)).toContain('MoSCoW')
  })
})
