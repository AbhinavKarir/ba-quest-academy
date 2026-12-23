import { useRef } from 'react'
import { Link } from 'react-router-dom'
import { Button, SiteVideo } from '../../ui'
import { CHAPTERS, clock } from './chapters'
import { SitePage } from './SitePage'
import styles from './Site.module.css'

/** `/guide`: the how-to video, with every chapter written out for anyone who cannot or would rather not watch. */
export function Guide() {
  const video = useRef<HTMLVideoElement>(null)
  const jump = (at: number) => {
    const v = video.current
    if (!v) return
    v.currentTime = at
    // A browser may refuse to start it; the learner can still press Play from there.
    v.play()?.catch(() => {})
    v.scrollIntoView?.({ block: 'nearest' })
  }
  return (
    <SitePage title="How to use the site" lede="Watch the tour, or read each step below. No sign-up is needed.">
      <div className={styles.guideVideo}>
        <SiteVideo ref={video} name="how-to-use" label="How to use BA Quest Academy" describedBy="guide-note" />
        <p id="guide-note" className={styles.guideNote}>
          3 min 50 s, about 18 MB. Music, no speech. Everything it says is written below.
        </p>
      </div>
      <h2 className={styles.h2}>Step by step</h2>
      <ol className={styles.chapters}>
        {CHAPTERS.map((c) => (
          <li key={c.title} className={styles.chapter}>
            <h3 className={styles.chapterTitle}>{c.title}</h3>
            <p className={styles.p}>{c.text}</p>
            <button type="button" className={styles.jump} onClick={() => jump(c.at)}>
              {`Watch from ${clock(c.at)}`}
              <span className={styles.srOnly}>{`: ${c.title}`}</span>
            </button>
          </li>
        ))}
      </ol>
      <div className={styles.guideActions}>
        <Button variant="primary" as="a" href="#/levels">
          Go to the levels
        </Button>
        <Link to="/toolkit" className={styles.link}>Open the Toolkit</Link>
      </div>
    </SitePage>
  )
}
