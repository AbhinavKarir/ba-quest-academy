import { useCallback, useEffect, useId, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { announcePanelOpen, useClosedByOtherPanel } from '../layout/panels'
import styles from './SoundToggle.module.css'
import { useSound } from './sound'

function SpeakerIcon({ muted }: { muted: boolean }) {
  return (
    <svg
      className={styles.icon}
      viewBox="0 0 24 24"
      width="24"
      height="24"
      aria-hidden="true"
      focusable="false"
      data-muted={muted}
    >
      <path d="M3 9h4l5-4v14l-5-4H3z" fill="currentColor" />
      {muted ? (
        <path d="M16 9l6 6M22 9l-6 6" stroke="currentColor" strokeWidth="2" fill="none" />
      ) : (
        <path d="M16 8c2 2 2 6 0 8M19 5c4 4 4 10 0 14" stroke="currentColor" strokeWidth="2" fill="none" />
      )}
    </svg>
  )
}

export function SoundToggle() {
  const { on, setOn, waiting, musicOn, effectsOn, setMusicOn, setEffectsOn, music, effects, setMusic, setEffects } = useSound()
  const [open, setOpen] = useState(false)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const wrapRef = useRef<HTMLDivElement>(null)
  const panelId = useId()
  const musicId = useId()
  const effectsId = useId()
  const stateId = useId()
  const closePanel = useCallback(() => setOpen(false), [])
  useClosedByOtherPanel('sound', closePanel)

  useEffect(() => {
    if (!open) return
    const away = (e: Event) => {
      if (!wrapRef.current?.contains(e.target as Node)) {
        // Close only: the press already put focus where the visitor chose; Escape is what returns it here.
        setOpen(false)
      }
    }
    document.addEventListener('pointerdown', away)
    return () => document.removeEventListener('pointerdown', away)
  }, [open])

  function onKeyDown(e: KeyboardEvent) {
    if (e.key === 'Escape' && open) {
      e.stopPropagation()
      setOpen(false)
      buttonRef.current?.focus()
    }
  }

  return (
    <div className={styles.wrap} ref={wrapRef} onKeyDown={onKeyDown} data-sound-control>
      <button
        ref={buttonRef}
        type="button"
        className={styles.trigger}
        aria-expanded={open}
        aria-controls={panelId}
        aria-label="Sound settings"
        aria-describedby={stateId}
        data-sound-start
        onClick={() => {
          if (!open) announcePanelOpen('sound')
          setOpen(!open)
        }}
      >
        <SpeakerIcon muted={!on} />
        <span className={styles.label} aria-hidden="true">Sound</span>
        <span id={stateId} hidden>{on ? 'Sound is on' : 'Sound is off'}</span>
      </button>
      {/* The provider hears this press, like any other, and starts the music. */}
      {waiting && !open && (
        <button type="button" className={styles.hint} data-sound-start onClick={() => buttonRef.current?.focus()}>
          <svg className={styles.icon} viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false">
            <path d="M6 4l14 8-14 8z" fill="currentColor" />
          </svg>
          Play music
        </button>
      )}
      {open && (
        <div id={panelId} className={styles.panel} role="group" aria-label="Sound settings">
          {/* B9: one fixed name; aria-pressed carries the state, and the icon shows it. */}
          <button type="button" className={styles.toggle} aria-pressed={on} onClick={() => setOn(!on)}>
            <SpeakerIcon muted={!on} />
            Sound
          </button>
          {on && (
            <>
              <div className={styles.row}>
                <label className={styles.check}>
                  <input type="checkbox" name="music-on" checked={musicOn} onChange={(e) => setMusicOn(e.target.checked)} />
                  Music
                </label>
                <label htmlFor={musicId} className={styles.hidden}>Music volume</label>
                <input
                  id={musicId}
                  name="music"
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  disabled={!musicOn}
                  value={Math.round(music * 100)}
                  onChange={(e) => setMusic(Number(e.target.value) / 100)}
                />
              </div>
              <div className={styles.row}>
                <label className={styles.check}>
                  <input type="checkbox" name="effects-on" checked={effectsOn} onChange={(e) => setEffectsOn(e.target.checked)} />
                  Effects
                </label>
                <label htmlFor={effectsId} className={styles.hidden}>Effects volume</label>
                <input
                  id={effectsId}
                  name="effects"
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  disabled={!effectsOn}
                  value={Math.round(effects * 100)}
                  onChange={(e) => setEffects(Number(e.target.value) / 100)}
                />
              </div>
            </>
          )}
        </div>
      )}
    </div>
  )
}
