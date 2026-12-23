import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { checkStory } from '../../coach/checkStory'
import { loadReferences } from '../../content/load'
import { loadLevels } from '../../content/levels'
import { loadSite } from '../../content/site'
import { ctaFor } from '../../progress/cta'
import { nextLevel } from '../../progress/game'
import { useProgress } from '../../progress/useProgress'
import { Button, CoachCard, LevelTile, Panel, SiteVideo } from '../../ui'
import { usePageTitle } from '../../layout/usePageTitle'
import { HeroFigure } from './HeroFigure'
import styles from './Home.module.css'

export const SAMPLE_STORY =
  'As a chequing account holder, I want to get a text quickly when my balance drops below $100'

const ZONES = [
  { to: '/levels', name: 'Learn', blurb: 'Seven short levels from your first story to clear acceptance criteria.' },
  { to: '/practice', name: 'Practice', blurb: 'Write your own stories in the Story Lab and let the coach read them.' },
  { to: '/challenges', name: 'Challenges', blurb: 'Fix a story, spot the problem, split an epic or rank a backlog.' },
  { to: '/cases', name: 'Case studies', blurb: 'Two fictional banking briefs. Write the stories, then compare.' },
  { to: '/toolkit', name: 'Toolkit', blurb: 'Templates, a glossary, interview questions and a one-page cheat sheet.' },
]

/** The story from the video, in its three parts. */
const PARTS = [
  ['Who', 'As a bus rider,'],
  ['What', 'I want to see when my bus will arrive,'],
  ['Why', 'so that I don’t miss it.'],
]

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

/** "2026-12-21" to "21 December 2026", built by hand so no locale can change it. */
function formatDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number)
  return `${d} ${MONTHS[m - 1]} ${y}`
}

export function Home() {
  usePageTitle(null)
  const refs = useMemo(() => loadReferences(), [])
  const levels = useMemo(() => loadLevels(), [])
  const [progress] = useProgress()
  const cta = ctaFor(levels, progress)
  const next = nextLevel(levels, progress)
  const lastUpdated = loadSite().lastUpdated
  const findings = useMemo(() => checkStory(SAMPLE_STORY).slice(0, 2), [])

  return (
    <>
    <section className={styles.hero}>
      <div className={styles.intro}>
        <HeroFigure />
        <h1 tabIndex={-1} className={styles.title}>Write user stories that ship.</h1>
        <p className={styles.lede}>A free practice game for aspiring business analysts.</p>
        <div className={styles.actions}>
          <Button variant="primary" as="a" href={cta.href}>
            {cta.label}
          </Button>
          <Button variant="secondary" as="a" href="#/practice">
            Open the Story Lab
          </Button>
        </div>
        <div className={styles.levels}>
          {levels.map((l) => (
            <LevelTile
              key={l.id}
              n={l.n}
              state={progress.completedLevels.includes(l.id) ? 'done' : next?.id === l.id ? 'active' : 'locked'}
            />
          ))}
        </div>
      </div>
      <Panel as="div">
        <div className={styles.labHead}>
          <span>Story Lab</span>
          <span>The coach is reading</span>
        </div>
        <div className={styles.labBody}>
          <p className={styles.story}>{SAMPLE_STORY}</p>
          {findings.map((f) => (
            <CoachCard compact key={f.ruleId} finding={f} reference={refs.find((r) => r.id === f.sourceId)} />
          ))}
        </div>
      </Panel>
    </section>
    <section aria-labelledby="home-story" className={styles.watch}>
      <h2 id="home-story" className={styles.zonesTitle}>What is a user story?</h2>
      <div className={styles.big}>
        <SiteVideo name="user-story" label="What is a user story?" describedBy="home-story-text" />
      </div>
      <div className={styles.watchText}>
        <p id="home-story-text" className={styles.watchBody}>
          A user story is one short sentence about something a person needs. It says who wants it, what they want and
          why. In the video, a rider asks a team for “a bus app”. The team has to guess, builds the wrong thing, and the
          rider misses the bus. With who, what and why written down, the team builds an app that shows when the bus will
          arrive.
        </p>
        <dl className={styles.parts}>
          {PARTS.map(([part, text]) => (
            <div key={part}>
              <dt>{part}</dt>
              <dd>{text}</dd>
            </div>
          ))}
        </dl>
        <p className={styles.watchBody}>
          Business analysts use user stories to help everyone agree on what to build. Level 1 shows you how to write one.
        </p>
        <p className={styles.watchNote}>1 min 8 s, about 4 MB. Music, no speech.</p>
      </div>
    </section>
    <section aria-labelledby="home-video" className={styles.watch}>
      <h2 id="home-video" className={styles.zonesTitle}>See how it works</h2>
      <div className={styles.pair}>
        <div>
          <SiteVideo name="trailer" label="BA Quest Academy trailer" describedBy="home-video-text" />
          <h3 className={styles.watchName}>The trailer</h3>
          <p id="home-video-text" className={styles.watchBody}>
            One small story walks through all seven levels. It finds its reason, washes off the clutter, gets through a
            quality gate, proves that it works, is sliced into smaller pieces and handles a bank’s rules.
          </p>
          <p className={styles.watchNote}>1 min 20 s, about 8 MB. Music, no speech.</p>
        </div>
        <div>
          <SiteVideo name="how-to-use" label="How to use BA Quest Academy" describedBy="home-guide-text" />
          <h3 className={styles.watchName}>How to use the site</h3>
          <p id="home-guide-text" className={styles.watchBody}>
            A tour of the levels, the quiz, the Story Lab, the challenges and case studies, and where your progress is
            kept. <Link to="/guide">Read it step by step</Link>
          </p>
          <p className={styles.watchNote}>3 min 50 s, about 18 MB. Music, no speech.</p>
        </div>
      </div>
    </section>
    <section aria-labelledby="home-zones" className={styles.zones}>
      <h2 id="home-zones" className={styles.zonesTitle}>Zones</h2>
      <p className={styles.practise} data-testid="home-practise">
        You’ll practise writing user stories and acceptance criteria for fictional Canadian banking scenarios. A
        rule-based coach checks the structure of each story and explains what to fix. Everything runs in your browser,
        with no sign-up.
      </p>
      <ul className={styles.zoneList}>
        {ZONES.map((z) => (
          <li key={z.to}>
            <Link to={z.to} className={styles.zone}>
              <strong className={styles.zoneName}>{z.name}</strong>
              <span className={styles.zoneBlurb}>{z.blurb}</span>
            </Link>
          </li>
        ))}
      </ul>
      <p className={styles.updated}>
        Last updated <time dateTime={lastUpdated}>{formatDate(lastUpdated)}</time>
      </p>
    </section>
    </>
  )
}
