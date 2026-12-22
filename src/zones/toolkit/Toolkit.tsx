import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { loadReferences } from '../../content/load'
import { loadGlossary, loadInterview, loadTemplates, searchGlossary } from '../../content/toolkit'
import { Button, Panel, SourceLink } from '../../ui'
import { usePageTitle } from '../../layout/usePageTitle'
import { useCopy } from '../../ui/useCopy'
import { sourceLabel } from '../levels/sourceLabel'
import styles from './Toolkit.module.css'

function countText(n: number): string {
  if (n === 0) return 'No terms match.'
  return n === 1 ? '1 term' : `${n} terms`
}

/** `/toolkit`: templates, glossary, interview questions and the cheat sheet. */
export function Toolkit() {
  usePageTitle('Toolkit')
  const templates = useMemo(() => loadTemplates(), [])
  const glossary = useMemo(() => loadGlossary(), [])
  const interview = useMemo(() => loadInterview(), [])
  const refs = useMemo(() => new Map(loadReferences().map((r) => [r.id, r])), [])
  const [query, setQuery] = useState('')
  const { status: copyStatus, copiedKey: copied, copy } = useCopy()

  const shown = searchGlossary(glossary, query)

  return (
    <div className={styles.page}>
      <h1 tabIndex={-1} className={styles.title}>Toolkit</h1>
      <p className={styles.lede}>
        Templates to copy, words to look up, questions to practise out loud, and a one-page cheat sheet.
      </p>

      <section aria-labelledby="tk-templates" className={styles.section}>
        <h2 id="tk-templates" className={styles.h2}>Templates</h2>
        <p role="status" data-testid="copy-status" className={styles.status}>{copyStatus}</p>
        <div className={styles.stack}>
          {templates.map((t) => (
            <Panel key={t.id} as="article" className={styles.card}>
              <h3 className={styles.h3}>{t.title}</h3>
              <p className={styles.note}>{t.note}</p>
              <pre className={styles.pre}>{t.body}</pre>
              <Button
                variant="secondary"
                ariaLabel={`${copied === t.id ? 'Copied' : 'Copy'} ${t.title}`}
                onClick={() => void copy(t.id, t.body, `Copied ${t.title}.`)}
              >
                {copied === t.id ? 'Copied' : 'Copy'}
              </Button>
            </Panel>
          ))}
        </div>
      </section>

      <section aria-labelledby="tk-glossary" className={styles.section}>
        <h2 id="tk-glossary" className={styles.h2}>Glossary</h2>
        <label className={styles.label} htmlFor="tk-search">Search the glossary</label>
        <input
          id="tk-search"
          name="glossary-search"
          type="search"
          className={styles.input}
          value={query}
          autoComplete="off"
          onChange={(e) => setQuery(e.target.value)}
        />
        <p role="status" data-testid="glossary-status" className={styles.status}>{countText(shown.length)}</p>
        {/* L10: no empty panel when nothing matches; the status line says so. */}
        {shown.length > 0 && (
          <Panel className={styles.card}>
            <dl className={styles.dl}>
              {shown.map((g) => {
                const ref = g.sourceId ? refs.get(g.sourceId) : undefined
                return (
                  <div key={g.term} className={styles.entry}>
                    <dt className={styles.term}>{g.term}</dt>
                    <dd className={styles.def}>
                      {g.definition}
                      {ref && (
                        <>
                          {' '}
                          <SourceLink reference={ref}>{sourceLabel(ref.apa)}</SourceLink>
                        </>
                      )}
                    </dd>
                  </div>
                )
              })}
            </dl>
          </Panel>
        )}
      </section>

      <section aria-labelledby="tk-interview" className={styles.section}>
        <h2 id="tk-interview" className={styles.h2}>Interview questions</h2>
        <div className={styles.stack}>
          {interview.map((q) => {
            const ref = q.sourceId ? refs.get(q.sourceId) : undefined
            return (
              <details key={q.id} className={styles.details}>
                <summary className={styles.summary}>{q.question}</summary>
                <div className={styles.answer}>
                  {q.answer.map((p, i) => (
                    <p key={i}>{p}</p>
                  ))}
                  {ref && (
                    <p className={styles.sources}>
                      <SourceLink reference={ref}>{sourceLabel(ref.apa)}</SourceLink>
                    </p>
                  )}
                </div>
              </details>
            )
          })}
        </div>
      </section>

      <section aria-labelledby="tk-sheet" className={styles.section}>
        <h2 id="tk-sheet" className={styles.h2}>Cheat sheet</h2>
        <p className={styles.note}>
          The story pattern, Given/When/Then, INVEST and a split checklist on one page. Print it or keep it open.
        </p>
        <a
          className={styles.download}
          href={`${import.meta.env.BASE_URL}ba-quest-cheat-sheet.pdf`}
          download
        >
          Download the cheat sheet (PDF, 1 page)
        </a>
      </section>

      <p className={styles.refs}>
        <Link to="/references" className={styles.refLink}>See every source on the References page.</Link>
      </p>
    </div>
  )
}
