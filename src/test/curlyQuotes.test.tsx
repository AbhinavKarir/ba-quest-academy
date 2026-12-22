/// <reference types="node" />
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import App from '../App'
import { stringLiterals } from './stringLiterals'

/**
 * CONTRIBUTING.md: anything a learner reads uses curly quotes (’ ‘ “ ”). Two guards:
 * 1. every string value in content/**.json (the nickname word list aside, which is never shown), and
 * 2. the rendered text, title and labelling attributes of every route, plus a Story Lab check,
 * 3. the learner-facing text in index.html (title, meta text, noscript), and
 * 4. every string literal in the copy modules (boardCopy.ts, useCopy.ts, coachSummary.ts).
 * Documented exceptions, outside these modules: developer-only content-validation errors, CSS
 * selectors, the CSV escaping and the stored Story Lab priority value "Won't" (saved progress).
 * No allow-list is needed: Given/When/Then examples and templates are plain text, not code, so they
 * use curly quotes too. Straight quotes stay only where a learner types (the coach folds both kinds).
 */
const STRAIGHT = /['"]/
const rootDir = join(import.meta.dirname, '..', '..')
const contentDir = join(rootDir, 'content')

const jsonFiles = (readdirSync(contentDir, { recursive: true }) as string[])
  .filter((f) => f.endsWith('.json') && !f.endsWith('board-words.json'))
  .sort()

function straightStrings(value: unknown, path: string, out: string[]): string[] {
  if (typeof value === 'string') {
    if (STRAIGHT.test(value) && !/^https?:\/\//.test(value)) out.push(`${path}: ${value}`)
  } else if (Array.isArray(value)) value.forEach((v, i) => straightStrings(v, `${path}[${i}]`, out))
  else if (value && typeof value === 'object')
    for (const [k, v] of Object.entries(value)) straightStrings(v, `${path}.${k}`, out)
  return out
}

describe('content uses curly quotes', () => {
  it('finds the content files', () => {
    expect(jsonFiles.length).toBeGreaterThan(15)
  })

  for (const file of jsonFiles) {
    it(`${file} has no straight quote in any string`, () => {
      const data: unknown = JSON.parse(readFileSync(join(contentDir, file), 'utf8'))
      expect(straightStrings(data, file, [])).toEqual([])
    })
  }
})

/** Text a learner reads or hears on the page: the body text, the tab title and labelling attributes. */
function shownText(): string {
  const attrs = ['aria-label', 'alt', 'title', 'placeholder', 'aria-description', 'aria-roledescription']
  const labels = [...document.body.querySelectorAll('*')].flatMap((el) =>
    attrs.map((a) => el.getAttribute(a)).filter((v): v is string => v !== null),
  )
  return [document.title, document.body.textContent ?? '', ...labels].join('\n')
}

/** Every straight quote still shown, with a little context on each side. */
function offending(text: string): string[] {
  return [...text.matchAll(/['"]/g)].map((m) => text.slice(Math.max(0, m.index - 40), m.index + 40))
}

afterEach(() => {
  window.location.hash = ''
  localStorage.clear()
})

const ROUTES = [
  '#/',
  '#/practice',
  '#/levels',
  '#/levels/the-card',
  '#/levels/the-why',
  '#/levels/expert',
  '#/challenges',
  ...['stub-reason', 'two-in-one', 'accessible-bills', 'first-account', 'round-up', 'remove-app'].map(
    (id) => `#/challenges/${id}`,
  ),
  '#/cases',
  '#/cases/accessible-online-banking',
  '#/cases/open-banking-consent',
  '#/toolkit',
  '#/leaderboard',
  '#/references',
  '#/about',
  '#/privacy',
  '#/accessibility',
  '#/credits',
  '#/no-such-page',
]

describe('rendered pages use curly quotes', () => {
  for (const hash of ROUTES) {
    it(`${hash} shows no straight quote`, async () => {
      window.location.hash = hash
      render(<App />)
      await screen.findByRole('heading', { level: 1 })
      expect(offending(shownText())).toEqual([])
    })
  }

  it('the Story Lab coach findings show no straight quote', async () => {
    window.location.hash = '#/practice'
    render(<App />)
    const story = await screen.findByLabelText('User story')
    fireEvent.change(story, { target: { value: "As a user, I want a fast and easy screen and to see stuff, see wireframe 4" } })
    fireEvent.click(screen.getByRole('button', { name: 'Check' }))
    expect(await screen.findAllByText(/Fix this|Likely issue|Worth a look/)).not.toHaveLength(0)
    expect(offending(shownText().replace(/As a user, I want a fast[^\n]*wireframe 4/g, ''))).toEqual([])
  })
})

describe('index.html text uses curly quotes', () => {
  const html = readFileSync(join(rootDir, 'index.html'), 'utf8')
  const head = html.slice(0, html.indexOf('</head>'))

  it('the title', () => {
    const title = head.match(/<title>([^<]*)<\/title>/)?.[1]
    expect(title).toBeTruthy()
    expect(title).not.toMatch(STRAIGHT)
  })

  it('every text meta: description, Open Graph and Twitter text', () => {
    const metas = [...head.matchAll(/<meta (?:name|property)="([^"]+)" content="([^"]*)"/g)]
      .filter(([, key]) => /^(description|og:|twitter:)/.test(key))
      .filter(([, , content]) => !/^https?:\/\//.test(content))
    expect(metas.map(([, key]) => key)).toEqual(
      expect.arrayContaining(['description', 'og:title', 'og:description', 'og:image:alt', 'twitter:title']),
    )
    for (const [, key, content] of metas) expect(content, key).not.toMatch(/['"]|&quot;|&#39;|&apos;/)
  })

  it('the noscript text (tags and their attributes aside)', () => {
    const ns = html.match(/<noscript>([\s\S]*?)<\/noscript>/)?.[1] ?? ''
    const text = ns.replace(/<[^>]*>/g, ' ')
    expect(text).toMatch(/JavaScript/)
    expect(text).not.toMatch(/['"]|&quot;|&#39;|&apos;/)
  })
})

describe('copy modules use curly quotes', () => {
  it('the literal scanner skips comments and finds a straight quote in a literal', () => {
    const src = [
      "// don't count this",
      "/* or 'this' */",
      "const a = 'It\\'s plain'",
      'const b = `Moved ${"x"} to ‘y’`',
      'const c = "fine’s"',
    ].join('\n')
    expect(stringLiterals(src)).toEqual(["It's plain", 'x', 'Moved  to ‘y’', 'fine’s'])
  })

  for (const file of ['src/zones/leaderboard/boardCopy.ts', 'src/ui/useCopy.ts', 'src/zones/practice/coachSummary.ts']) {
    it(`${file} has no straight quote in any string`, () => {
      const literals = stringLiterals(readFileSync(join(rootDir, file), 'utf8'))
      expect(literals.length).toBeGreaterThan(0)
      expect(literals.filter((l) => STRAIGHT.test(l))).toEqual([])
    })
  }
})
