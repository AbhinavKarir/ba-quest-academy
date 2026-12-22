import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { policy } from '../../scripts/csp'

const html = readFileSync('index.html', 'utf8')

describe('content security policy', () => {
  it('allows the inline theme script by its exact hash, and no other inline script or eval', () => {
    const inline = /<script>([\s\S]*?)<\/script>/.exec(html)![1]
    const script = policy(html).split('; ').find((d) => d.startsWith('script-src'))!
    expect(script).toBe(`script-src 'self' 'sha256-${createHash('sha256').update(inline).digest('base64')}'`)
  })

  it('lets the page talk only to itself and the board', () => {
    expect(policy(html)).toContain("connect-src 'self';")
    expect(policy(html, 'https://abc.supabase.co/')).toContain("connect-src 'self' https://abc.supabase.co;")
    expect(policy(html, 'not a url')).toContain("connect-src 'self';")
  })

  it('refuses everything it does not list', () => {
    expect(policy(html)).toMatch(/^default-src 'none'; /)
    expect(policy(html)).toContain("base-uri 'none'")
  })
})
