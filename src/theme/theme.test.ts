/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { applyTheme, readTheme, saveTheme, THEME_KEY, THEMES } from './theme'
import { darkTokens, lightTokens } from '../test/tokenBlocks'

const html = readFileSync(join(import.meta.dirname, '..', '..', 'index.html'), 'utf8')
const root = document.documentElement

/** The classic (non-module) inline script in the head: it sets data-theme before first paint. */
const bootScript = (() => {
  const head = html.slice(0, html.indexOf('</head>'))
  const m = head.match(/<script>([\s\S]*?)<\/script>/)
  return m?.[1] ?? ''
})()
const runBoot = () => new Function(bootScript)()

function failingStorage(): Storage {
  return {
    getItem: () => {
      throw new Error('blocked')
    },
    setItem: () => {
      throw new Error('blocked')
    },
    removeItem: () => {
      throw new Error('blocked')
    },
    clear: () => {},
    key: () => null,
    length: 0,
  }
}

beforeEach(() => {
  localStorage.clear()
  root.removeAttribute('data-theme')
})
afterEach(() => {
  vi.unstubAllGlobals()
  root.removeAttribute('data-theme')
  document.head.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.remove())
})

describe('the stored theme choice (bqa.theme.v1)', () => {
  it('is System, Light or Dark, System by default', () => {
    expect(THEMES).toEqual(['system', 'light', 'dark'])
    expect(THEME_KEY).toBe('bqa.theme.v1')
    expect(readTheme()).toBe('system')
  })

  it('reads a saved choice', () => {
    saveTheme('dark')
    expect(localStorage.getItem(THEME_KEY)).toBe('dark')
    expect(readTheme()).toBe('dark')
    saveTheme('light')
    expect(readTheme()).toBe('light')
  })

  it('falls back to System for anything else (Zod .catch)', () => {
    for (const bad of ['', 'Dark', '"dark"', 'night', '{}']) {
      localStorage.setItem(THEME_KEY, bad)
      expect(readTheme(), bad).toBe('system')
    }
  })

  it('survives storage that throws (private mode, blocked storage)', () => {
    vi.stubGlobal('localStorage', failingStorage())
    expect(readTheme()).toBe('system')
    expect(() => saveTheme('dark')).not.toThrow()
  })

  it('is kept apart from the progress save', () => {
    saveTheme('dark')
    expect(Object.keys(localStorage)).toEqual([THEME_KEY])
  })
})

describe('applyTheme', () => {
  it('sets data-theme for Light and Dark, and removes it for System', () => {
    applyTheme('dark')
    expect(root.dataset.theme).toBe('dark')
    applyTheme('light')
    expect(root.dataset.theme).toBe('light')
    applyTheme('system')
    expect(root.hasAttribute('data-theme')).toBe(false)
  })

  it('points the browser colour (theme-color) at the chosen theme, and back at the media queries for System', () => {
    document.head.insertAdjacentHTML(
      'beforeend',
      `<meta name="theme-color" content="${lightTokens['--ground']}" media="(prefers-color-scheme: light)" data-scheme="light" />` +
        `<meta name="theme-color" content="${darkTokens['--ground']}" media="(prefers-color-scheme: dark)" data-scheme="dark" />`,
    )
    const [light, dark] = document.head.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')
    applyTheme('dark')
    expect(dark.getAttribute('media')).toBe('all')
    expect(light.getAttribute('media')).toBe('not all')
    applyTheme('light')
    expect(light.getAttribute('media')).toBe('all')
    expect(dark.getAttribute('media')).toBe('not all')
    applyTheme('system')
    expect(light.getAttribute('media')).toBe('(prefers-color-scheme: light)')
    expect(dark.getAttribute('media')).toBe('(prefers-color-scheme: dark)')
  })
})

describe('the inline boot script in index.html (no flash of the wrong theme)', () => {
  it('is a small classic script in the head, after the theme-color metas and before the stylesheets and the app', () => {
    expect(bootScript).toContain(THEME_KEY)
    expect(bootScript.length).toBeLessThan(400)
    const head = html.slice(0, html.indexOf('</head>'))
    const at = head.indexOf('<script>')
    expect(at).toBeGreaterThan(-1)
    expect(at).toBeGreaterThan(head.lastIndexOf('<meta name="theme-color"'))
    expect(at).toBeLessThan(head.indexOf('<link rel="icon"'))
    expect(html.indexOf('<script type="module"')).toBeGreaterThan(at)
  })

  it('applies a stored Light or Dark choice exactly as applyTheme does', () => {
    for (const choice of ['light', 'dark'] as const) {
      localStorage.setItem(THEME_KEY, choice)
      root.removeAttribute('data-theme')
      runBoot()
      expect(root.dataset.theme).toBe(choice)
    }
  })

  it('points the browser colour at a stored Light or Dark choice before the app loads', () => {
    document.head.insertAdjacentHTML(
      'beforeend',
      '<meta name="theme-color" content="#F7F2E8" media="(prefers-color-scheme: light)" data-scheme="light" />' +
        '<meta name="theme-color" content="#161A24" media="(prefers-color-scheme: dark)" data-scheme="dark" />',
    )
    const [light, dark] = document.head.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')
    localStorage.setItem(THEME_KEY, 'dark')
    runBoot()
    expect([light.getAttribute('media'), dark.getAttribute('media')]).toEqual(['not all', 'all'])
    // applyTheme still restores the media queries for System afterwards.
    applyTheme('system')
    expect([light.getAttribute('media'), dark.getAttribute('media')]).toEqual([
      '(prefers-color-scheme: light)',
      '(prefers-color-scheme: dark)',
    ])
    localStorage.setItem(THEME_KEY, 'system')
    runBoot()
    expect([light.getAttribute('media'), dark.getAttribute('media')]).toEqual([
      '(prefers-color-scheme: light)',
      '(prefers-color-scheme: dark)',
    ])
  })

  it('leaves System, junk and a missing value to the media query', () => {
    for (const value of ['system', 'night', '"dark"', null]) {
      if (value === null) localStorage.removeItem(THEME_KEY)
      else localStorage.setItem(THEME_KEY, value)
      root.removeAttribute('data-theme')
      runBoot()
      expect(root.hasAttribute('data-theme'), String(value)).toBe(false)
    }
  })

  it('ignores storage that throws', () => {
    vi.stubGlobal('localStorage', failingStorage())
    expect(runBoot).not.toThrow()
    expect(root.hasAttribute('data-theme')).toBe(false)
  })
})

describe('index.html theme-color', () => {
  it('has one entry per theme, each with its media query and its --ground token', () => {
    const metas = [...html.matchAll(/<meta name="theme-color" content="([^"]+)" media="([^"]+)" data-scheme="([^"]+)" \/>/g)]
    expect(metas.map((m) => [m[1], m[2], m[3]])).toEqual([
      [lightTokens['--ground'], '(prefers-color-scheme: light)', 'light'],
      [darkTokens['--ground'], '(prefers-color-scheme: dark)', 'dark'],
    ])
  })
})
