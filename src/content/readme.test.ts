// @vitest-environment node
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = join(import.meta.dirname, '..', '..')

describe('README Copyright section', () => {
  it('opens with the notice and says the work is not licensed for reuse', () => {
    const readme = readFileSync(join(ROOT, 'README.md'), 'utf8').replace(/\r\n/g, '\n')
    const section = readme.split('\n## Copyright\n')[1]?.split('\n## ')[0] ?? ''
    const lines = section.trim().split('\n').filter(Boolean)
    expect(lines[0]).toBe('© 2026 Abhinav Karir. All rights reserved.')
    expect(lines[1]).toMatch(/not licensed for reuse/)
    expect(lines[1]).toMatch(/own licen[cs]e/)
  })
})
