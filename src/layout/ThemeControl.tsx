import { useEffect, useState } from 'react'
import { applyTheme, parseTheme, readTheme, saveTheme, THEME_KEY, THEMES, type ThemeChoice } from '../theme/theme'
import styles from './Shell.module.css'

const LABEL: Record<ThemeChoice, string> = { system: 'System', light: 'Light', dark: 'Dark' }

/**
 * Appearance: System (follows the device), Light or Dark. In the footer because the nav has no room at
 * 1140px. The inline script in index.html has already applied a stored choice before first paint; this
 * applies it again (the theme-color metas too) and on every change, including a change made in
 * another tab (the storage event; a cleared storage, key null, means System).
 */
export function ThemeControl() {
  const [choice, setChoice] = useState<ThemeChoice>(readTheme)

  useEffect(() => {
    applyTheme(choice)
  }, [choice])

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === THEME_KEY || e.key === null) setChoice(parseTheme(e.newValue))
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  const choose = (next: ThemeChoice) => {
    saveTheme(next)
    setChoice(next)
  }

  return (
    <fieldset className={styles.appearance}>
      <legend className={styles.appearanceLegend}>Appearance</legend>
      <div className={styles.appearanceOptions}>
        {THEMES.map((t) => (
          <label key={t} className={styles.appearanceOption}>
            <input
              type="radio"
              name="appearance"
              value={t}
              checked={choice === t}
              onChange={() => choose(t)}
              className={styles.appearanceRadio}
            />
            {LABEL[t]}
          </label>
        ))}
      </div>
    </fieldset>
  )
}
