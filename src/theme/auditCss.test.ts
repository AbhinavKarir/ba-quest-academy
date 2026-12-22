// @vitest-environment node
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// The CSS-only fixes from the 2026-12-21 audits, guarded so a later edit cannot quietly undo them.
// Each was also checked in Chrome.
const src = join(import.meta.dirname, '..')
const css = (file: string) => readFileSync(join(src, file), 'utf8')
const squash = (s: string) => s.replace(/\s+/g, ' ')

describe('audit CSS fixes', () => {
  it('B2: the unlock dialog tiles wrap and the dialog contains overscroll', () => {
    const c = squash(css('ui/UnlockDialog.module.css'))
    expect(c).toMatch(/\.tiles \{[^}]*flex-wrap: wrap;/)
    expect(c).not.toMatch(/flex-wrap: nowrap/)
    expect(c).toMatch(/\.dialog \{[^}]*overscroll-behavior: contain;/)
  })

  it('B15: the unlock dialog heading shows the focus ring', () => {
    expect(squash(css('ui/UnlockDialog.module.css'))).toMatch(/\.heading:focus-visible \{ outline: 3px solid var\(--hint\);/)
  })

  it('B6: buttons, nav links, footer links and the Menu button react to hover, only on devices that hover', () => {
    const ui = squash(css('ui/ui.module.css'))
    const shell = squash(css('layout/Shell.module.css'))
    expect(ui).toMatch(/@media \(hover: hover\) \{[^@]*\.btn:not\(\[aria-disabled='true'\]\):hover \{[^}]*transform: translate\(-1px, -1px\);/)
    expect(shell).toMatch(/@media \(hover: hover\) \{[^@]*\.link:hover \{[^}]*text-decoration: underline;/)
    expect(shell).toMatch(/@media \(hover: hover\) \{[^@]*\.footerLink:hover \{[^}]*text-decoration-thickness/)
    expect(shell).toMatch(/@media \(hover: hover\) \{[^@]*\.menuButton:hover \{/)
  })

  it('round 1: a press still pushes the button in on hover devices (the press rule wins over hover)', () => {
    const ui = squash(css('ui/ui.module.css'))
    const hover = ui.indexOf(".btn:not([aria-disabled='true']):hover")
    const press = ui.indexOf(".btn:not([aria-disabled='true']):active {")
    expect(hover).toBeGreaterThan(-1)
    expect(press).toBeGreaterThan(hover)
    expect(ui.slice(press)).toMatch(/^[^}]*transform: translate\(3px, 3px\);[^}]*box-shadow: 2px 2px 0 var\(--shadow\);/)
    const shell = squash(css('layout/Shell.module.css'))
    const menuHover = shell.indexOf('.menuButton:hover')
    const menuPress = shell.indexOf('.menuButton:active {')
    expect(menuPress).toBeGreaterThan(menuHover)
    expect(shell.slice(menuPress)).toMatch(/^[^}]*transform: translate\(3px, 3px\);/)
  })

  it('round 1: the hover shadow is a token, not a literal', () => {
    expect(squash(css('ui/ui.module.css'))).not.toMatch(/6px 6px 0/)
    expect(squash(css('layout/Shell.module.css'))).not.toMatch(/6px 6px 0/)
    expect(squash(css('ui/ui.module.css'))).toMatch(/box-shadow: var\(--shadow-btn-hover\);/)
  })

  it('L5: buttons animate transform only (the shadow changes without a transition)', () => {
    const btn = squash(css('ui/ui.module.css')).match(/\.btn \{[^}]*\}/)![0]
    expect(btn).toMatch(/transition: transform var\(--dur-fast\) var\(--ease-out\);/)
    expect(btn).not.toMatch(/transition:[^;]*box-shadow/)
  })

  it('B16: progress fills stay visible in forced-colours mode', () => {
    for (const file of [
      'zones/levels/LessonPlayer.module.css',
      'zones/levels/LevelPath.module.css',
      'zones/challenges/Prioritise.module.css',
      'ui/ui.module.css',
    ]) {
      expect(squash(css(file)), file).toMatch(/@media \(forced-colors: active\) \{[^@]*forced-color-adjust: none;[^@]*Highlight/)
    }
  })

  it('L3, L6: tap behaviour and balanced headings are set globally', () => {
    const g = squash(css('theme/global.css'))
    expect(g).toMatch(/touch-action: manipulation;/)
    expect(g).toMatch(/-webkit-tap-highlight-color: transparent;/)
    expect(g).toMatch(/h1, h2, h3 \{[^}]*text-wrap: balance;/)
  })

  it('L7: numbers that change use tabular figures', () => {
    for (const [file, rule] of [
      ['zones/levels/LessonPlayer.module.css', '.stepLabel'],
      ['zones/levels/LessonPlayer.module.css', '.xp'],
      ['zones/levels/LevelPath.module.css', '.xp'],
      ['zones/challenges/Challenges.module.css', '.xp'],
      ['zones/challenges/Prioritise.module.css', '.meterText'],
    ]) {
      const block = squash(css(file)).match(new RegExp(`\\${rule} \\{[^}]*\\}`))?.[0] ?? ''
      expect(block, `${file} ${rule}`).toMatch(/font-variant-numeric: tabular-nums;/)
    }
  })

  it('L14: a dragged Split card cannot select text', () => {
    expect(squash(css('zones/challenges/Split.module.css'))).toMatch(/\[data-dragging='true'\][^{]*\{[^}]*user-select: none;/)
  })
})
