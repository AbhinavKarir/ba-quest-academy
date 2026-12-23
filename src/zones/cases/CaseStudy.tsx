import { useEffect, useMemo, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { loadReferences } from '../../content/load'
import type { CaseStudy as CaseData } from '../../content/cases'
import { loadCases } from '../../content/cases'
import { usePageTitle } from '../../layout/usePageTitle'
import { loadDraft, useDraftAutosave, usePruneDrafts } from '../../progress/drafts'
import { useSound } from '../../sound/sound'
import { Button, Panel, SourceLink } from '../../ui'
import { sourceLabel } from '../levels/sourceLabel'
import { NotFound } from '../placeholder/Placeholder'
import { evaluateDraft, findRepeats, type CaseDraft, type Repeat } from './evaluate'
import { showAdvice } from '../practice/showAdvice'
import { StoryEditor } from './StoryEditor'
import { useCasePass } from './useCasePass'
import styles from './Cases.module.css'

/** `/cases/:id`: the case page. Unknown id: not found. */
export function CaseStudy() {
  const { id } = useParams()
  const data = useMemo(() => loadCases().find((c) => c.id === id), [id])
  // Drafts for cases or story numbers no longer in the content are dropped.
  usePruneDrafts('case:', () =>
    loadCases().flatMap((c) => Array.from({ length: c.task.count }, (_, i) => `case:${c.id}:${i + 1}`)),
  )
  if (!data) return <NotFound />
  return <CasePage key={data.id} data={data} />
}

type Status =
  | { kind: 'fail'; bad: number[]; repeats: Repeat[] }
  | { kind: 'pass'; gained: number }
  | { kind: 'again' }
  | { kind: 'noxp' }

function needWork(bad: number[]): string {
  if (bad.length === 0) return ''
  if (bad.length === 1) return `Story ${bad[0]} needs work.`
  const head = bad.slice(0, -1).join(', ')
  return `Stories ${head} and ${bad[bad.length - 1]} need work.`
}

type Field = 'story' | 'criteria'
const NOT_INVALID = { story: false, criteria: false }

function CasePage({ data }: { data: CaseData }) {
  usePageTitle(data.title)
  const refs = useMemo(() => loadReferences(), [])
  const { play } = useSound()
  const { pass, badge, done } = useCasePass()
  const [doneBefore] = useState(() => done.includes(data.id))
  // each story's draft comes back on the next visit, and a pass clears them all.
  const keys = useMemo(() => Array.from({ length: data.task.count }, (_, i) => `case:${data.id}:${i + 1}`), [data])
  const [drafts, setDrafts] = useState<CaseDraft[]>(() =>
    keys.map((key) => loadDraft(key) ?? { story: '', criteria: '' }),
  )
  const blankDrafts = useMemo(() => Object.fromEntries(keys.map((key) => [key, { story: '', criteria: '' }])), [keys])
  const { clear: clearDrafts } = useDraftAutosave(
    Object.fromEntries(keys.map((key, i) => [key, drafts[i]])),
    blankDrafts,
  )
  // Boxes the last Check marked as needing work (B13), and the boxes themselves for focus (B12).
  const [invalid, setInvalid] = useState(() => keys.map(() => NOT_INVALID))
  const fields = useRef<Record<string, HTMLTextAreaElement | null>>({})
  const [tick, setTick] = useState(0)
  const [status, setStatus] = useState<Status | null>(null)
  const [revealed, setRevealed] = useState(false)
  // Component state only: the model answer was shown before a pass, so this visit awards nothing.
  const [forfeit, setForfeit] = useState(false)
  const [asking, setAsking] = useState(false)
  const statusRef = useRef<HTMLDivElement>(null)
  const questionRef = useRef<HTMLParagraphElement>(null)
  const revealBtnRef = useRef<HTMLSpanElement>(null)
  const modelRef = useRef<HTMLHeadingElement>(null)
  // Focus moves (WCAG 2.4.3) once the element it targets is rendered. A field is "<n>:<story|criteria>".
  const focusNext = useRef<'question' | 'button' | 'model' | `${number}:${Field}` | null>(null)
  useEffect(() => {
    const target = focusNext.current
    if (!target) return
    focusNext.current = null
    const el =
      target === 'button'
        ? revealBtnRef.current?.querySelector('button')
        : target === 'question' || target === 'model'
          ? { question: questionRef, model: modelRef }[target].current
          : fields.current[target]
    el?.focus()
    // The coach's advice for that box, so it is on screen as well.
    const summaryId = el instanceof HTMLTextAreaElement ? el.getAttribute('aria-describedby') : null
    if (summaryId) showAdvice(summaryId)
  })

  const evals = drafts.map((d) => evaluateDraft(d, data.task.expect))

  function check() {
    setTick((t) => t + 1)
    const bad = evals.flatMap((e, i) => (e.ok ? [] : [i + 1]))
    // A pass also needs every story to be different.
    const repeats = findRepeats(drafts)
    const marks = evals.map((e, i) => ({
      story: !e.storyOk || repeats.some((r) => r.story === i + 1),
      criteria: !e.criteriaOk,
    }))
    setInvalid(marks)
    if (bad.length > 0 || repeats.length > 0) {
      play('try-again')
      setStatus({ kind: 'fail', bad, repeats })
      // B12: start the learner at the first box that needs work; its coach summary describes it.
      const first = marks.findIndex((m) => m.story || m.criteria)
      focusNext.current = `${first + 1}:${marks[first].story ? 'story' : 'criteria'}`
      return
    }
    clearDrafts(keys)
    setRevealed(true)
    play('correct')
    if (forfeit) {
      setStatus({ kind: 'noxp' })
      return
    }
    const outcome = pass(data.id) // idempotent: a repeat earns nothing
    if (outcome.xpGained > 0) {
      setStatus({ kind: 'pass', gained: outcome.xpGained })
    } else {
      setStatus({ kind: 'again' })
    }
  }

  function show() {
    setRevealed(true)
    setAsking(false)
    focusNext.current = 'model'
    if (!doneBefore && !done.includes(data.id)) setForfeit(true)
  }

  const gainedNote = (s: Status) => {
    switch (s.kind) {
      case 'fail':
        return (
          <strong>
            {[needWork(s.bad), ...s.repeats.map((r) => `Story ${r.story} repeats story ${r.of}.`)]
              .filter(Boolean)
              .join(' ')}
          </strong>
        )
      case 'pass':
        return (
          <>
            <span className={styles.xp}>{`+${s.gained}`}</span>
            <div>
              <strong>Case passed.</strong>
              <p className={styles.okSmall}>Every story passed the coach. Compare yours with the model answer below.</p>
            </div>
          </>
        )
      case 'again':
        return (
          <div>
            <strong>Passed again.</strong>
            <p className={styles.okSmall}>XP only counts the first time.</p>
          </div>
        )
      case 'noxp':
        return <strong>Checked. No XP because the model answer was shown.</strong>
    }
  }

  return (
    <div className={styles.page}>
      <h1 tabIndex={-1} className={styles.title}>{data.title}</h1>
      <p className={styles.scenario}>{`Fictional sample scenario: ${data.scenario}.`}</p>

      <section aria-labelledby="case-brief" className={styles.section}>
        <h2 id="case-brief" className={styles.h2}>Brief</h2>
        {data.brief.map((p) => (
          <p key={p} className={styles.reading}>
            {p}
          </p>
        ))}
      </section>

      <section aria-labelledby="case-people" className={styles.section}>
        <h2 id="case-people" className={styles.h2}>Stakeholders</h2>
        <p className={styles.note}>Fictional stakeholders.</p>
        <ul className={styles.people}>
          {data.stakeholders.map((s) => (
            <li key={s.name}>
              <figure className={styles.person}>
                <blockquote className={styles.quote}>{s.quote}</blockquote>
                <figcaption className={styles.who}>
                  <strong>{s.name}</strong>
                  <span>{s.role}</span>
                </figcaption>
              </figure>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="case-task" className={styles.section}>
        <h2 id="case-task" className={styles.h2}>Your task</h2>
        <p className={styles.reading}>{data.task.prompt}</p>
        <div className={styles.editors}>
          {drafts.map((d, i) => (
            <StoryEditor
              key={i}
              index={i + 1}
              draft={d}
              onDraft={(next) => {
                setDrafts((all) => all.map((x, j) => (j === i ? next : x)))
                // An edited box is no longer marked from the last Check.
                setInvalid((all) =>
                  all.map((m, j) =>
                    j === i ? { story: m.story && next.story === d.story, criteria: m.criteria && next.criteria === d.criteria } : m,
                  ),
                )
              }}
              evaluation={evals[i]}
              refs={refs}
              checkTick={tick}
              invalid={invalid[i]}
              fieldRef={(field, el) => {
                fields.current[`${i + 1}:${field}`] = el
              }}
            />
          ))}
        </div>
        <div className={styles.actions}>
          <Button variant="primary" onClick={check}>
            Check my stories
          </Button>
          {!revealed && !asking && (
            <span ref={revealBtnRef}>
              <Button
                variant="secondary"
                onClick={() => {
                  if (doneBefore) show()
                  else {
                    setAsking(true)
                    focusNext.current = 'question'
                  }
                }}
              >
                {doneBefore ? 'Show the model answer' : 'Show the model answer (no XP for this case)'}
              </Button>
            </span>
          )}
        </div>
        {asking && !revealed && (
          <div role="group" aria-labelledby="case-confirm-q" className={styles.confirm}>
            <p id="case-confirm-q" tabIndex={-1} ref={questionRef} className={styles.confirmText}>
              Showing the model answer now means no XP for this case on this visit. Show it?
            </p>
            <div className={styles.actions}>
              <Button variant="secondary" onClick={show}>
                Show it
              </Button>
              <Button
                variant="primary"
                onClick={() => {
                  setAsking(false)
                  focusNext.current = 'button'
                }}
              >
                Keep trying
              </Button>
            </div>
          </div>
        )}
        <div
          role="status"
          tabIndex={-1}
          ref={statusRef}
          data-testid="case-status"
          className={styles.statusSlot}
        >
          {status && <div className={styles.ok}>{gainedNote(status)}</div>}
        </div>
        <div role="status" className={styles.badgeSlot}>
          {badge && (
            <p className={styles.badge}>
              <strong>{`Badge earned: ${badge.name}`}</strong> {badge.reason}
            </p>
          )}
        </div>
      </section>

      {revealed && (
        <section aria-labelledby="case-model" className={styles.section}>
          <Panel className={styles.model}>
            <h2 className={styles.h2} id="case-model" tabIndex={-1} ref={modelRef}>
              Model answer
            </h2>
            <p className={styles.reading}>
              Your stories don’t need to match. Check that each one answers a stakeholder concern and that every
              criterion can be tested.
            </p>
            {data.compareNote && <p className={styles.reading}>{data.compareNote}</p>}
            <ol className={styles.modelList}>
              {data.model.map((m, i) => (
                <li key={m.story} className={styles.modelItem}>
                  <h3 className={styles.modelTitle}>{`Model story ${i + 1}`}</h3>
                  <p className={styles.modelStory}>{m.story}</p>
                  <ul className={styles.criteria}>
                    {m.criteria
                      .split(/\n\s*\n/)
                      .map((b) => b.trim())
                      .filter(Boolean)
                      .map((block) => (
                        <li key={block} className={styles.criterion}>
                          {block}
                        </li>
                      ))}
                  </ul>
                  <p className={styles.why}>
                    <strong>Why: </strong>
                    {m.why}
                  </p>
                </li>
              ))}
            </ol>
          </Panel>
        </section>
      )}

      <section aria-labelledby="case-sources" className={styles.section}>
        <h2 id="case-sources" className={styles.h2}>Sources</h2>
        <ul className={styles.sources}>
          {data.sources.map((sid) => {
            const ref = refs.find((r) => r.id === sid)
            if (!ref) return null
            const label = sourceLabel(ref.apa)
            return (
              <li key={sid}>
                <SourceLink reference={ref}>{label}</SourceLink>
              </li>
            )
          })}
        </ul>
      </section>
    </div>
  )
}
