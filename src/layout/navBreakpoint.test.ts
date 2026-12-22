// @vitest-environment node
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const css = readFileSync(join(import.meta.dirname, 'Shell.module.css'), 'utf8').replace(/\s+/g, ' ')

// with six links the full bar needs 1140px (measured in Chrome with the longest CTAs).
// The menu and the full bar must meet with no gap and no overlap.
describe('nav breakpoint', () => {
  it('shows the full bar from 1140px and the Menu button below it', () => {
    expect(css).toMatch(/@media \(max-width: 1139px\) \{ \.menuButton \{ display: inline-flex;/)
    expect(css).toMatch(/@media \(min-width: 1140px\) \{ \.bar \{ column-gap: 14px;/)
    expect(css).not.toMatch(/1023px|1024px/)
  })
})
