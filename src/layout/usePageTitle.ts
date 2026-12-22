import { useEffect } from 'react'

export const SITE_NAME = 'BA Quest Academy'
/** The home page's title, also the static <title> in index.html. */
export const HOME_TITLE = `${SITE_NAME} | Practise writing user stories`
export const ERROR_TITLE = `Page didn’t load | ${SITE_NAME}`

/** "{Page} | BA Quest Academy", page first and brand last; the home page has its own. */
export function pageTitle(page: string | null): string {
  return page === null ? HOME_TITLE : `${page} | ${SITE_NAME}`
}

/** Sets the document title while the page is shown (tabs, history, bookmarks, screen readers). */
export function usePageTitle(page: string | null): void {
  useEffect(() => {
    document.title = pageTitle(page)
  }, [page])
}
