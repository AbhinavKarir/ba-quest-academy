// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'

// Parked item 5: the quiz, Expert mode and Spot the problem share one set of answer-option styles.
const srcDir = join(import.meta.dirname, '..')
const css = readdirSync(srcDir, { recursive: true, encoding: 'utf8' })
  .filter((f) => f.endsWith('.css'))
  .map((f) => ({ file: relative(srcDir, join(srcDir, f)), text: readFileSync(join(srcDir, f), 'utf8') }))

const OWN = ['.option {', '.option:has(.radio:checked)', '.radio {', '.right {', '.wrong {']

describe('shared answer-option styles', () => {
  it('live only in src/ui/Options.module.css', () => {
    for (const rule of OWN) {
      const owners = css.filter((c) => c.text.includes(rule)).map((c) => c.file)
      expect(owners, rule).toEqual(['ui/Options.module.css'])
    }
  })

  it('are imported by the quiz, Expert mode, Spot the problem and Prioritise', () => {
    for (const file of [
      'zones/levels/Quiz.tsx',
      'zones/levels/ExpertMode.tsx',
      'zones/challenges/SpotChallenge.tsx',
      'zones/challenges/PrioritiseChallenge.tsx',
    ]) {
      expect(readFileSync(join(srcDir, file), 'utf8'), file).toContain("from '../../ui/Options.module.css'")
    }
  })
})
