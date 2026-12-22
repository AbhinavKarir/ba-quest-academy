/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

/** src/theme/tokens.css as text. */
export const tokensCss = readFileSync(join(import.meta.dirname, '..', 'theme', 'tokens.css'), 'utf8')

/** The colour tokens every theme must declare (as 6-digit hex). */
export const COLOUR_TOKENS = [
  '--ground',
  '--panel',
  '--panel-2',
  '--line',
  '--ink',
  '--ink-soft',
  '--action',
  '--hint',
  '--fix',
  '--shadow',
  '--track',
  '--on-action',
] as const

/** The body of the first rule whose selector is exactly `selector`, searched from `from`. */
function ruleBody(css: string, selector: string, from = 0): string | null {
  const at = css.indexOf(`${selector} {`, from)
  if (at === -1) return null
  const open = css.indexOf('{', at)
  const close = css.indexOf('}', open)
  return css.slice(open + 1, close)
}

/** The declarations of one rule body, by custom property name. */
function declarations(body: string | null): Record<string, string> {
  if (body === null) return {}
  return Object.fromEntries([...body.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]))
}

/** The light theme: the first plain `:root` block. */
export const lightTokens = declarations(ruleBody(tokensCss, ':root'))

/** The dark theme when chosen: `:root[data-theme='dark']`. */
export const darkTokens = declarations(ruleBody(tokensCss, ":root[data-theme='dark']"))

/** The dark theme when the choice is System and the device prefers dark. */
export const systemDarkTokens = (() => {
  const media = tokensCss.indexOf('@media (prefers-color-scheme: dark)')
  if (media === -1) return {}
  return declarations(ruleBody(tokensCss, ":root:not([data-theme='light'])", media))
})()

/** A 6-digit hex value as [r, g, b], or throws naming the token and theme. */
export function rgb(tokens: Record<string, string>, name: string, theme: string): [number, number, number] {
  const m = tokens[name]?.match(/^#([0-9a-fA-F]{6})$/)
  if (!m) throw new Error(`${name} is not a 6-digit hex token in the ${theme} theme`)
  const n = parseInt(m[1], 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

/** WCAG 2.x contrast ratio of two colours. */
export function contrast(a: [number, number, number], b: [number, number, number]): number {
  const lum = ([r, g, bl]: [number, number, number]) => {
    const lin = (v: number) => {
      const s = v / 255
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
    }
    return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(bl)
  }
  const [x, y] = [lum(a), lum(b)]
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}
