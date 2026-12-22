// @vitest-environment node
/// <reference types="node" />
import { readFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { HOME_TITLE } from '../layout/usePageTitle'
import { fontPreloadTags } from '../../scripts/fontPreload'

// SEO audit options 1 and 4: one well-described home URL under the GitHub Pages base path.
const root = join(import.meta.dirname, '..', '..')
const html = readFileSync(join(root, 'index.html'), 'utf8')
const SITE = 'https://abhinavkarir.github.io/ba-quest-academy/'
const meta = (attr: 'name' | 'property', key: string) =>
  html.match(new RegExp(`<meta ${attr}="${key}" content="([^"]*)"`))?.[1]

function pngSize(file: string): { width: number; height: number } {
  const b = readFileSync(join(root, 'public', file))
  expect(b.subarray(1, 4).toString('latin1'), file).toBe('PNG')
  return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }
}

describe('index.html head', () => {
  it('is Canadian English with the home title', () => {
    expect(html).toMatch(/<html lang="en-CA">/)
    expect(html).toContain(`<title>${HOME_TITLE}</title>`)
  })

  it('has a meta description of 120 to 160 characters that names the topic', () => {
    const d = meta('name', 'description')!
    expect(d.length).toBeGreaterThanOrEqual(120)
    expect(d.length).toBeLessThanOrEqual(160)
    expect(d).toMatch(/user stories/)
    expect(d).toMatch(/acceptance criteria/)
  })

  it('has an absolute canonical URL with the trailing slash', () => {
    expect(html).toContain(`<link rel="canonical" href="${SITE}" />`)
  })

  it('has Open Graph tags with an absolute 1200x630 image and its alt text', () => {
    expect(meta('property', 'og:type')).toBe('website')
    expect(meta('property', 'og:site_name')).toBe('BA Quest Academy')
    expect(meta('property', 'og:title')).toBe(HOME_TITLE)
    expect(meta('property', 'og:description')).toBe(meta('name', 'description'))
    expect(meta('property', 'og:url')).toBe(SITE)
    expect(meta('property', 'og:image')).toBe(`${SITE}og-image.png`)
    expect(meta('property', 'og:image:width')).toBe('1200')
    expect(meta('property', 'og:image:height')).toBe('630')
    expect(meta('property', 'og:image:alt')!.length).toBeGreaterThan(20)
    expect(meta('property', 'og:locale')).toBe('en_CA')
  })

  it('has Twitter card tags matching Open Graph', () => {
    expect(meta('name', 'twitter:card')).toBe('summary_large_image')
    expect(meta('name', 'twitter:title')).toBe(HOME_TITLE)
    expect(meta('name', 'twitter:description')).toBe(meta('name', 'description'))
    expect(meta('name', 'twitter:image')).toBe(`${SITE}og-image.png`)
    expect(meta('name', 'twitter:image:alt')).toBe(meta('property', 'og:image:alt'))
  })

  it('sets theme-color to the --ground token', () => {
    const ground = readFileSync(join(root, 'src/theme/tokens.css'), 'utf8').match(/--ground:\s*(#[0-9A-Fa-f]{6})/)![1]
    expect(meta('name', 'theme-color')).toBe(ground)
  })

  it('links the favicon set under the base path', () => {
    expect(html).toContain('<link rel="icon" type="image/svg+xml" href="%BASE_URL%favicon.svg" />')
    expect(html).toContain('<link rel="icon" type="image/png" sizes="32x32" href="%BASE_URL%favicon-32.png" />')
    expect(html).toContain('<link rel="apple-touch-icon" href="%BASE_URL%apple-touch-icon.png" />')
  })

  it('has a noscript message that names the site and links the portfolio', () => {
    const ns = html.match(/<noscript>([\s\S]*?)<\/noscript>/)?.[1] ?? ''
    expect(ns).toMatch(/BA Quest Academy/)
    expect(ns).toMatch(/JavaScript/)
    expect(ns).toContain('href="https://abhinavkarir.github.io/"')
    // Round 1: global.css (linked in the head) gives it the token colours and fonts; the inline style
    // only spaces it, in rem and ch, no px.
    expect(ns).not.toMatch(/\d px|\dpx/)
  })

  it('has no structured data and no em dashes', () => {
    expect(html).not.toMatch(/ld\+json/)
    expect(html).not.toContain('\u2014')
  })
})

describe('public files', () => {
  it('og-image.png is 1200x630', () => {
    expect(pngSize('og-image.png')).toEqual({ width: 1200, height: 630 })
  })

  it('favicon-32.png is 32x32 and apple-touch-icon.png is 180x180', () => {
    expect(pngSize('favicon-32.png')).toEqual({ width: 32, height: 32 })
    expect(pngSize('apple-touch-icon.png')).toEqual({ width: 180, height: 180 })
  })

  it("favicon.svg is the project's own mark, not Vite's", () => {
    const svg = readFileSync(join(root, 'public/favicon.svg'), 'utf8')
    expect(svg).toContain('<title>BA Quest Academy</title>')
    expect(svg).not.toMatch(/863bff/i)
  })

  it('robots.txt allows everything and points at the sitemap', () => {
    const robots = readFileSync(join(root, 'public/robots.txt'), 'utf8')
    expect(robots).toMatch(/^User-agent: \*$/m)
    expect(robots).toMatch(/^Allow: \/$/m)
    expect(robots).toContain(`Sitemap: ${SITE}sitemap.xml`)
  })

  it('sitemap.xml lists only the home URL', () => {
    const xml = readFileSync(join(root, 'public/sitemap.xml'), 'utf8')
    expect(xml).toContain('xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"')
    expect([...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1])).toEqual([SITE])
  })

  it('the image script is committed next to its output', () => {
    expect(existsSync(join(root, 'scripts/brand_assets.py'))).toBe(true)
  })
})

describe('font preloads (L16)', () => {
  const bundle = [
    'assets/index-abc.js',
    'assets/public-sans-latin-400-normal-8Rpg0ruU.woff2',
    'assets/public-sans-latin-400-normal-SBbinRkI.woff',
    'assets/public-sans-latin-700-normal-BqJmxWdE.woff2',
    'assets/public-sans-latin-800-normal-Cymo4W0O.woff2',
    'assets/silkscreen-latin-700-normal-CSE2nhgM.woff2',
    'assets/silkscreen-latin-400-normal-CtPo2yA5.woff2',
    'assets/source-serif-4-latin-400-normal-DJ5YJwmz.woff2',
  ]

  it('preloads the wordmark, body and heading woff2 files only, under the base path', () => {
    expect(fontPreloadTags(bundle, '/ba-quest-academy/')).toEqual([
      ['/ba-quest-academy/assets/public-sans-latin-400-normal-8Rpg0ruU.woff2'],
      ['/ba-quest-academy/assets/public-sans-latin-800-normal-Cymo4W0O.woff2'],
      ['/ba-quest-academy/assets/silkscreen-latin-700-normal-CSE2nhgM.woff2'],
    ].map(([href]) => ({
      tag: 'link',
      attrs: { rel: 'preload', as: 'font', type: 'font/woff2', href, crossorigin: '' },
      injectTo: 'head',
    })))
  })
})
