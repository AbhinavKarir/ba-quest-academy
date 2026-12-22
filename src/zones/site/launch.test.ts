/// <reference types="node" />
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { loadSite } from '../../content/site'

// Run with BQA_LAUNCH=1 before a release. Without it, the About page hides a missing photo and email.
describe.skipIf(process.env.BQA_LAUNCH !== '1')('launch check', () => {
  it('has the photo and email supplied', () => {
    const { photo, email } = loadSite()
    if (photo === null || email === null) {
      throw new Error('Abhinav must supply his photo and email before launch')
    }
    expect(email).toBeTruthy()
    expect(existsSync(join('public', photo)), `public/${photo} is set in content/site.json but the file is missing`).toBe(true)
  })
})
