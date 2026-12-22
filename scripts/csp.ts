import { createHash } from 'node:crypto'
import type { Plugin } from 'vite'

/**
 * The page's content security policy: the list of places the browser may load from. Anything not
 * listed is refused, so code injected into the page could neither run nor send data elsewhere.
 *
 * - scripts: the site's own files, plus the inline theme script in index.html, allowed by its exact hash;
 * - connections: the site itself and the online board's address, when there is one.
 *
 * GitHub Pages cannot send headers, so this ships as a meta tag. (A meta tag cannot stop other sites
 * from framing the page; only a header can.)
 */
export function policy(html: string, boardUrl = ''): string {
  const hashes = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(
    (m) => `'sha256-${createHash('sha256').update(m[1]).digest('base64')}'`,
  )
  let board = ''
  try {
    board = ` ${new URL(boardUrl.trim()).origin}`
  } catch {
    // no board address: the board is switched off
  }
  return [
    "default-src 'none'",
    `script-src 'self' ${hashes.join(' ')}`.trim(),
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self'",
    "media-src 'self'",
    `connect-src 'self'${board}`,
    "base-uri 'none'",
    "form-action 'none'",
  ].join('; ')
}

/** Adds the policy to the built page only; the development server needs its own inline scripts. */
export function contentSecurityPolicy(boardUrl?: string): Plugin {
  return {
    name: 'content-security-policy',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler: (html) =>
        html.replace(
          '<meta charset="UTF-8" />',
          `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${policy(html, boardUrl)}" />`,
        ),
    },
  }
}
