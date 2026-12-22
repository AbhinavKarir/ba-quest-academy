import { usePageTitle } from '../../layout/usePageTitle'
import { Button } from '../../ui'
import styles from './Placeholder.module.css'

type Props = {
  title: string
  children: string
  /** Also offer a way back to the home page. */
  home?: boolean
}

/** A stand-in page for a route that is not built yet. */
export function Placeholder({ title, children, home = false }: Props) {
  usePageTitle(title)
  return (
    <div className={styles.page}>
      <h1 tabIndex={-1} className={styles.title}>{title}</h1>
      <p className={styles.lede}>{children}</p>
      <div className={styles.actions}>
        <Button variant="secondary" as="a" href="#/practice">
          Open the Story Lab
        </Button>
        {home && (
          <Button variant="secondary" as="a" href="#/">
            Back to the start
          </Button>
        )}
      </div>
    </div>
  )
}

/** The not-found page: the `*` route and unknown level ids. */
export function NotFound() {
  return (
    <Placeholder title="Page not found" home>
      That page doesn’t exist.
    </Placeholder>
  )
}
