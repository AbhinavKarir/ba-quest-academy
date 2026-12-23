import { useCallback, useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react'
import { useSound } from '../sound/sound'
import styles from './SiteVideo.module.css'

/**
 * One of the site's own videos (public/videos). It never plays by itself and nothing but the picture
 * is downloaded until Play is pressed. The site's music stays silent while it plays. The videos have
 * on-screen words and music but no speech, so each page that shows one also says it in text.
 *
 * Before the first play a large button covers the picture, because browsers start a waiting video only
 * from their own small control and people click the middle.
 */
export function SiteVideo({ name, label, describedBy, ref }: {
  /** File name without its ending; the picture shown before Play shares it. */
  name: string
  label: string
  /** id of the text that says what the video shows. */
  describedBy?: string
  ref?: Ref<HTMLVideoElement>
}) {
  const { hold } = useSound()
  const holding = useRef(false)
  const video = useRef<HTMLVideoElement>(null)
  const [started, setStarted] = useState(false)
  useImperativeHandle(ref, () => video.current!, [])
  const quiet = useCallback(
    (on: boolean) => {
      if (holding.current === on) return
      holding.current = on
      hold(on)
    },
    [hold],
  )
  // Leaving the page in the middle of a video gives the music back.
  useEffect(() => () => quiet(false), [quiet])

  const start = () => {
    const v = video.current
    if (!v) return
    // The button goes away once it plays, so the keyboard moves on to the video's own controls.
    v.focus()
    v.play()?.catch(() => {})
  }

  const file = `${import.meta.env.BASE_URL}videos/${name}`
  return (
    <div className={styles.frame}>
    <video
      ref={video}
      className={styles.video}
      controls
      playsInline
      preload="none"
      width={1920}
      height={1080}
      poster={`${file}.jpg`}
      aria-label={label}
      aria-describedby={describedBy}
      onPlay={() => {
        setStarted(true)
        quiet(true)
      }}
      onPause={() => quiet(false)}
      onEnded={() => quiet(false)}
      onError={() => quiet(false)}
    >
      <source src={`${file}.mp4`} type="video/mp4" />
      Your browser can’t play this video. <a href={`${file}.mp4`}>Download it instead</a>.
    </video>
    {!started && (
      <button type="button" className={styles.cover} aria-label={`Play video: ${label}`} onClick={start}>
        <span className={styles.play}>
          <svg viewBox="0 0 24 24" width="40" height="40" aria-hidden="true">
            <path d="M7 4.5v15l12.5-7.5z" fill="currentColor" />
          </svg>
        </span>
      </button>
    )}
    </div>
  )
}
