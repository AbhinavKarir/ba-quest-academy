import { describe, expect, it } from 'vitest'
import { COLOUR_TOKENS, contrast, darkTokens, lightTokens, rgb, systemDarkTokens } from '../test/tokenBlocks'

// Every pair is checked in BOTH themes: Daylight Arcade (light) and After Hours (dark).
const THEMES = [
  ['light', lightTokens],
  ['dark', darkTokens],
] as const

const ratio = (tokens: Record<string, string>, theme: string, fg: string, bg: string) =>
  contrast(rgb(tokens, fg, theme), rgb(tokens, bg, theme))

// The text/background pairs the UI actually uses, at 4.5:1 (WCAG 1.4.3 AA for normal text).
const PAIRS: Array<[string, string]> = [
  ['--ink', '--ground'],
  ['--ink', '--panel'],
  ['--ink', '--panel-2'],
  ['--ink-soft', '--ground'],
  ['--ink-soft', '--panel'],
  ['--ink-soft', '--panel-2'],
  ['--action', '--ground'],
  ['--action', '--panel'],
  ['--action', '--panel-2'],
  ['--hint', '--ground'],
  ['--hint', '--panel'],
  ['--hint', '--panel-2'],
  ['--fix', '--ground'],
  ['--fix', '--panel'],
  ['--fix', '--panel-2'],
  ['--on-action', '--action'], // primary button label
  ['--ink-soft', '--panel'], // disabled button label
]

// Outlines, focus rings and finding borders against the surfaces they sit on, at 3:1 (WCAG 1.4.11).
const UI_PARTS: Array<[string, string]> = [
  ['--line', '--ground'],
  ['--line', '--panel'],
  ['--line', '--panel-2'],
  ['--hint', '--ground'], // focus ring, "Worth a look" and correct-answer borders
  ['--hint', '--panel'],
  ['--hint', '--panel-2'],
  ['--action', '--ground'], // active level tile outline, progress fill
  ['--action', '--panel'],
  ['--fix', '--panel'], // "Fix this" finding border, wrong-answer border
  ['--fix', '--panel-2'],
  ['--hint', '--track'], // Prioritise meter fill on its empty track
  ['--fix', '--track'],
  ['--action', '--track'], // lesson and level progress fills
]

describe('text contrast of the design tokens', () => {
  it('computes known ratios correctly (sanity check of the helper)', () => {
    expect(ratio(lightTokens, 'light', '--ink', '--ink')).toBeCloseTo(1, 5)
    expect(ratio(lightTokens, 'light', '--ink', '--panel')).toBeGreaterThan(15)
    expect(contrast([0, 0, 0], [255, 255, 255])).toBeCloseTo(21, 5)
  })

  for (const [theme, tokens] of THEMES) {
    for (const [fg, bg] of PAIRS) {
      it(`${theme}: ${fg} on ${bg} is at least 4.5:1`, () => {
        expect(ratio(tokens, theme, fg, bg)).toBeGreaterThanOrEqual(4.5)
      })
    }
    for (const [fg, bg] of UI_PARTS) {
      it(`${theme}: ${fg} against ${bg} is at least 3:1 (UI part)`, () => {
        expect(ratio(tokens, theme, fg, bg)).toBeGreaterThanOrEqual(3)
      })
    }
  }

  // Dark mode exists for comfort, so its body text aims higher: 7:1 (AAA) on every surface.
  for (const fg of ['--ink', '--ink-soft']) {
    for (const bg of ['--ground', '--panel', '--panel-2']) {
      it(`dark: ${fg} on ${bg} is at least 7:1`, () => {
        expect(ratio(darkTokens, 'dark', fg, bg)).toBeGreaterThanOrEqual(7)
      })
    }
  }
})

describe('the dark theme (After Hours)', () => {
  for (const name of COLOUR_TOKENS) {
    it(`declares ${name} for light, chosen dark and system dark`, () => {
      expect(() => rgb(lightTokens, name, 'light')).not.toThrow()
      expect(() => rgb(darkTokens, name, 'dark')).not.toThrow()
      expect(() => rgb(systemDarkTokens, name, 'system dark')).not.toThrow()
    })
  }

  it('declares the same tokens, with the same values, whether dark is chosen or comes from the system', () => {
    expect(systemDarkTokens).toEqual(darkTokens)
  })

  it('redefines every light colour token, so no light colour leaks into dark', () => {
    for (const name of COLOUR_TOKENS) expect(darkTokens[name], name).not.toBe(lightTokens[name])
  })

  it('uses no pure black background and no pure white text', () => {
    for (const bg of ['--ground', '--panel', '--panel-2']) expect(darkTokens[bg].toLowerCase()).not.toBe('#000000')
    for (const fg of ['--ink', '--ink-soft']) expect(darkTokens[fg].toLowerCase()).not.toBe('#ffffff')
  })

  it('keeps the hard shadows visible: the shadow is lighter than the page', () => {
    expect(ratio(darkTokens, 'dark', '--shadow', '--ground')).toBeGreaterThanOrEqual(1.8)
    const black: [number, number, number] = [0, 0, 0]
    const lighter = (name: string) => contrast(rgb(darkTokens, name, 'dark'), black)
    expect(lighter('--shadow')).toBeGreaterThan(lighter('--ground'))
  })
})
