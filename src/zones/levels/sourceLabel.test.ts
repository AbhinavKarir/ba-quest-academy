import { describe, expect, it } from 'vitest'
import { loadReferences } from '../../content/load'
import { sourceLabel } from './sourceLabel'

describe('sourceLabel', () => {
  it.each([
    ['Jeffries, R. (2001, August 30). Essential XP: Card, conversation, confirmation.', 'Jeffries, 2001'],
    ['Wake, B. (2003, August 17). INVEST in good stories, and SMART tasks. XP123.', 'Wake, 2003'],
    ['Cohn, M., & Smith, J. (2004). User stories applied. Addison-Wesley.', 'Cohn and Smith, 2004'],
    [
      'Lucassen, G., Dalpiaz, F., van der Werf, J. M. E. M., & Brinkkemper, S. (2016). Improving agile requirements. Requirements Engineering.',
      'Lucassen et al., 2016',
    ],
    ['Cohn, M. (2004a). User stories applied. Addison-Wesley.', 'Cohn, 2004a'],
    ['Smith, J.-P., & Lee, K. (2020). Hyphenated initials. Journal.', 'Smith and Lee, 2020'],
    ['Government of Ontario. (n.d.). How to make websites accessible. Ontario.ca.', 'Government of Ontario, n.d.'],
    [
      'Department of Finance Canada. (2026, June 27). Consumer-Driven Banking Regulations (proposed). Canada Gazette.',
      'Department of Finance Canada, 2026',
    ],
  ])('%s -> %s', (apa, label) => {
    expect(sourceLabel(apa)).toBe(label)
  })

  it('gives every reference a short, non-empty label', () => {
    for (const r of loadReferences()) {
      const label = sourceLabel(r.apa)
      expect(label.length).toBeGreaterThan(0)
      expect(label.length).toBeLessThan(60)
    }
  })
})
