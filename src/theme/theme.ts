import { z } from 'zod'

/**
 * The Appearance choice (footer): System follows the device, Light is Daylight Arcade, Dark is After Hours.
 * Stored in localStorage under its own key, apart from the progress save. The inline script in index.html
 * does what readTheme + applyTheme do for a stored Light or Dark choice, data-theme and the theme-color
 * metas, before first paint (theme.test.ts runs that exact script).
 */
export const THEMES = ['system', 'light', 'dark'] as const
export type ThemeChoice = (typeof THEMES)[number]
export const THEME_KEY = 'bqa.theme.v1'

const themeSchema = z.enum(THEMES).catch('system')

/** A stored value as a choice: anything but system, light or dark (null included) is System. */
export function parseTheme(value: string | null): ThemeChoice {
  return themeSchema.parse(value)
}

/** The saved choice, or System when there is none, it is not valid, or storage is blocked. */
export function readTheme(): ThemeChoice {
  try {
    return parseTheme(localStorage.getItem(THEME_KEY))
  } catch {
    return 'system'
  }
}

/** Saves the choice; a blocked or full storage only means it is not remembered next time. */
export function saveTheme(choice: ThemeChoice): void {
  try {
    localStorage.setItem(THEME_KEY, choice)
  } catch {
    // Not remembered; the page still shows the choice until it is closed.
  }
}

const QUERY = { light: '(prefers-color-scheme: light)', dark: '(prefers-color-scheme: dark)' } as const

/**
 * Shows the choice: data-theme on <html> for Light or Dark (none for System, so the media query decides),
 * and the browser colour (the two theme-color metas) pointed at the shown theme.
 */
export function applyTheme(choice: ThemeChoice, root: HTMLElement = document.documentElement): void {
  if (choice === 'system') root.removeAttribute('data-theme')
  else root.setAttribute('data-theme', choice)
  const metas = document.head.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')
  metas.forEach((meta) => {
    // Each meta names its own theme in data-scheme (index.html), so this works after the boot script too.
    const own = meta.dataset.scheme === 'dark' ? 'dark' : 'light'
    meta.setAttribute('media', choice === 'system' ? QUERY[own] : choice === own ? 'all' : 'not all')
  })
}
