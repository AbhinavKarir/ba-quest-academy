// @vitest-environment node
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * Parked item 8: public/ba-quest-cheat-sheet.pdf is built from content by scripts/cheatsheet.py and
 * committed. The script writes a SHA-256 of its inputs into the PDF's Subject, so a content change
 * without `npm run cheatsheet` fails here. Same files, same order as INPUTS in the script; line
 * endings are read as LF on both sides, so a Windows checkout (CRLF) gives the same hash.
 */
const ROOT = join(import.meta.dirname, '..', '..')
const INPUTS = ['content/templates.json', 'content/glossary.json', 'src/layout/footerText.ts', 'scripts/cheatsheet.py']
const STALE = 'The cheat sheet is out of date. Run npm run cheatsheet.'

function inputHash(): string {
  const h = createHash('sha256')
  for (const file of INPUTS) h.update(readFileSync(join(ROOT, file), 'utf8').replace(/\r\n/g, '\n'), 'utf8')
  return h.digest('hex')
}

function pdfSubject(): string | null {
  const pdf = readFileSync(join(ROOT, 'public', 'ba-quest-cheat-sheet.pdf')).toString('latin1')
  return /\/Subject\s*\(([^)]*)\)/.exec(pdf)?.[1] ?? null
}

describe('cheat sheet PDF', () => {
  it('was built from the current content (Subject holds the input hash)', () => {
    expect(pdfSubject(), STALE).toBe(`content-sha256:${inputHash()}`)
  })

  it('stays one page', () => {
    const pdf = readFileSync(join(ROOT, 'public', 'ba-quest-cheat-sheet.pdf')).toString('latin1')
    expect(pdf.match(/\/Type\s*\/Page\b/g)?.length).toBe(1)
  })
})
