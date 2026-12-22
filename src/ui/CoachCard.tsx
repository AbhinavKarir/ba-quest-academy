import { useSound } from '../sound/sound'
import { useId, useState } from 'react'
import type { Finding } from '../coach/types'
import type { Reference } from '../content/schema'
import styles from './ui.module.css'

const LABELS: Record<Finding['severity'], string> = {
  firm: 'Fix this before saving',
  likely: 'Likely issue',
  hint: 'Worth a look',
}

export function CoachCard({
  finding,
  reference,
  compact = false,
  firmLabel,
  blocking = false,
  more = false,
}: {
  finding: Finding
  reference?: Reference
  compact?: boolean
  /** Replaces the firm label where "before saving" is the wrong context (the lesson player). */
  firmLabel?: string
  /** This finding blocks the task even though its rule is a hint (a task's mustClear): firm style. */
  blocking?: boolean
  /** A compact card offers a More disclosure for "Why it matters" and "Example". */
  more?: boolean
}) {
  const uid = useId()
  const { play } = useSound()
  const [open, setOpen] = useState(false)
  const severity = blocking ? 'firm' : finding.severity
  const label = severity === 'firm' && firmLabel ? firmLabel : LABELS[severity]
  const tone = severity === 'hint' ? styles.hint : styles.fix
  const source = reference && (
    <p>
      <a
        className={styles.src}
        href={reference.url}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`Source: ${reference.apa} (opens in a new tab)`}
      >
        Source
      </a>
    </p>
  )
  if (compact) {
    const criterionId = `${uid}-criterion`
    const moreId = `${uid}-more`
    return (
      <article className={`${styles.card} ${tone}`}>
        <span className={styles.tag}>{label}</span>
        <strong id={criterionId} className={styles.criterion}>{finding.criterion}</strong>
        <p>{finding.fix}</p>
        {more && (
          <>
            <button
              type="button"
              className={styles.more}
              aria-expanded={open}
              aria-controls={moreId}
              aria-describedby={criterionId}
              onClick={() => {
                if (!open) play('hint')
                setOpen(!open)
              }}
            >
              More
            </button>
            <div id={moreId} hidden={!open}>
              {open && (
                <>
                  <p>
                    <strong>Why it matters</strong> {finding.why}
                  </p>
                  <p>
                    <strong>Example</strong> {finding.example}
                  </p>
                </>
              )}
            </div>
          </>
        )}
        {source}
      </article>
    )
  }
  return (
    <article className={`${styles.card} ${tone}`}>
      <span className={styles.tag}>{label}</span>
      <strong className={styles.criterion}>{finding.criterion}</strong>
      <p>{finding.message}</p>
      <p>
        <strong>Why it matters</strong> {finding.why}
      </p>
      <p>
        <strong>How to fix</strong> {finding.fix}
      </p>
      <p>
        <strong>Example</strong> {finding.example}
      </p>
      {source}
    </article>
  )
}
