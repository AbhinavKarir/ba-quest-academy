import type { HtmlTagDescriptor, Plugin } from 'vite'

/**
 * L16: preload the fonts above the fold on first paint, so the wordmark and headline do not shift
 * when their fonts arrive: Silkscreen 700 (wordmark), Public Sans 400 (body) and 800 (h1).
 * The files have hashed names, so the build adds the links once it knows them.
 */
const ABOVE_THE_FOLD = [
  /^public-sans-latin-400-normal-[\w-]+\.woff2$/,
  /^public-sans-latin-800-normal-[\w-]+\.woff2$/,
  /^silkscreen-latin-700-normal-[\w-]+\.woff2$/,
]

/** `<link rel="preload">` tags for the bundle's above-the-fold woff2 files, in that order. */
export function fontPreloadTags(fileNames: string[], base: string): HtmlTagDescriptor[] {
  return ABOVE_THE_FOLD.flatMap((re) => fileNames.filter((f) => re.test(f.split('/').pop() ?? ''))).map((f) => ({
    tag: 'link',
    attrs: { rel: 'preload', as: 'font', type: 'font/woff2', href: `${base}${f}`, crossorigin: '' },
    injectTo: 'head' as const,
  }))
}

export function fontPreload(): Plugin {
  let base = '/'
  return {
    name: 'bqa-font-preload',
    apply: 'build',
    configResolved(config) {
      base = config.base
    },
    transformIndexHtml: {
      order: 'post',
      handler(_html, ctx) {
        return fontPreloadTags(Object.keys(ctx.bundle ?? {}), base)
      },
    },
  }
}
