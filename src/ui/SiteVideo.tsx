import { useCallback, useEffect, useRef, type Ref } from 'react'
import { useSound } from '../sound/sound'
import styles from './SiteVideo.module.css'

/**
 * One of the site's own videos (public/videos). It never plays by itself and nothing but the picture
 * is downloaded until Play is pressed. The site's music stays silent while it plays. The videos have
 * on-screen words and music but no speech, so each page that shows one also says it in text.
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

  const file = `${import.meta.env.BASE_URL}videos/${name}`
  return (
    <video
      ref={ref}
      className={styles.video}
      controls
      playsInline
      preload="none"
      width={1920}
      height={1080}
      poster={`${file}.jpg`}
      aria-label={label}
      aria-describedby={describedBy}
      onPlay={() => quiet(true)}
      onPause={() => quiet(false)}
      onEnded={() => quiet(false)}
      onError={() => quiet(false)}
    >
      <source src={`${file}.mp4`} type="video/mp4" />
      Your browser can’t play this video. <a href={`${file}.mp4`}>Download it instead</a>.
    </video>
  )
}
