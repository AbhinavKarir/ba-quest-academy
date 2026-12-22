/// <reference types="node" />
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { darkTokens, lightTokens } from '../test/tokenBlocks'

const srcDir = join(import.meta.dirname, '..')
const tokens = readFileSync(join(import.meta.dirname, 'tokens.css'), 'utf8')

// Every stylesheet under src (including *.module.css), keyed by path.
const allCss: Record<string, string> = Object.fromEntries(
  (readdirSync(srcDir, { recursive: true }) as string[])
    .filter((f) => f.endsWith('.css'))
    .map((f) => [f, readFileSync(join(srcDir, f), 'utf8')]),
)

const basename = (path: string) => path.split(/[\\/]/).pop() ?? path

function declared(name: string): string | undefined {
  const m = tokens.match(new RegExp(`${name}\\s*:\\s*([^;]+);`))
  return m?.[1].trim()
}

describe('design tokens', () => {
  const colours: Record<string, string> = {
    '--ground': '#F7F2E8',
    '--panel': '#FFFFFF',
    '--panel-2': '#FFF9EE',
    '--line': '#1F1F27',
    '--ink': '#17171E',
    '--ink-soft': '#45454F',
    '--action': '#C2410C',
    '--hint': '#1D4ED8',
    '--fix': '#B45309',
    '--shadow': '#17171E',
    '--track': '#E7DFD0',
  }
  for (const [name, hex] of Object.entries(colours)) {
    it(`declares ${name} as ${hex}`, () => {
      expect(declared(name)?.toLowerCase()).toBe(hex.toLowerCase())
    })
  }

  // After Hours, the dark theme.
  const dark: Record<string, string> = {
    '--ground': '#161A24',
    '--panel': '#1E2330',
    '--panel-2': '#252B3A',
    '--line': '#BDB5A6',
    '--ink': '#F2EBDD',
    '--ink-soft': '#C9C2B4',
    '--action': '#FB923C',
    '--hint': '#8DB4FF',
    '--fix': '#F2C14E',
    '--shadow': '#4B5368',
    '--track': '#343B4C',
    '--on-action': '#161A24',
  }
  for (const [name, hex] of Object.entries(dark)) {
    it(`declares ${name} as ${hex} in the dark theme`, () => {
      expect(darkTokens[name]?.toLowerCase()).toBe(hex.toLowerCase())
    })
  }

  it('declares the dialog backdrop (--scrim) in both themes', () => {
    expect(lightTokens['--scrim']).toMatch(/^rgb\(/)
    expect(darkTokens['--scrim']).toMatch(/^rgb\(/)
  })

  it('sets color-scheme with each theme, so form controls and scrollbars match', () => {
    expect(tokens).toMatch(/:root \{\s*color-scheme: light;/)
    expect(tokens).toMatch(/:root\[data-theme='dark'\] \{\s*color-scheme: dark;/)
    expect(tokens).toMatch(/:root:not\(\[data-theme='light'\]\) \{\s*color-scheme: dark;/)
  })

  const others: Record<string, string> = {
    '--text-body': '18px',
    '--text-small': '15px',
    '--text-lede': '21px',
    '--dur-fast': '150ms',
    '--dur': '250ms',
    '--ease-out': 'cubic-bezier(.2,.8,.2,1)',
    '--shadow-btn': '5px 5px 0 var(--shadow)',
    '--shadow-panel': '8px 8px 0 var(--shadow)',
    '--shadow-btn-hover': '6px 6px 0 var(--shadow)',
  }
  for (const [name, value] of Object.entries(others)) {
    it(`declares ${name} as ${value}`, () => {
      expect(declared(name)).toBe(value)
    })
  }

  for (const name of ['--font-sans', '--font-serif', '--font-pixel']) {
    it(`declares ${name}`, () => {
      expect(declared(name)).toBeTruthy()
    })
  }
})

describe('CSS outside the token and font files', () => {
  const files = Object.keys(allCss).filter((f) => !['tokens.css', 'fonts.css'].includes(basename(f)))

  it('finds global.css', () => {
    expect(files.map((f) => basename(f))).toContain('global.css')
  })

  for (const file of files) {
    const css = allCss[file]
    it(`${basename(file)} has no hex colour literals`, () => {
      expect(css).not.toMatch(/#[0-9a-f]{3,8}\b/i)
    })
    it(`${basename(file)} names no literal font family`, () => {
      const decls = [...css.matchAll(/font-family\s*:\s*([^;}]+)/gi)].map((m) => m[1].trim())
      for (const d of decls) expect(d).toMatch(/^var\(--font-[a-z-]+\)$/)
    })
  }
})
