/**
 * The string literals in TypeScript source, comments skipped: '...', "..." and the text parts of
 * `...` templates (expressions inside ${} are scanned as code, so their own literals count too).
 * Small on purpose: no regex literals are expected in the copy modules it reads. Escapes are kept
 * as written, apart from \' and \" which become the quote they stand for.
 */
export function stringLiterals(src: string): string[] {
  const out: string[] = []
  let i = 0

  function quoted(q: string): void {
    let s = ''
    i++
    while (i < src.length && src[i] !== q) {
      if (src[i] === '\\') {
        s += src[i + 1] === q ? q : src.slice(i, i + 2)
        i += 2
      } else s += src[i++]
    }
    i++
    out.push(s)
  }

  function template(): void {
    let s = ''
    i++
    while (i < src.length && src[i] !== '`') {
      if (src[i] === '\\') {
        s += src.slice(i, i + 2)
        i += 2
      } else if (src[i] === '$' && src[i + 1] === '{') {
        i += 2
        code('}')
        i++
      } else s += src[i++]
    }
    i++
    out.push(s)
  }

  function code(until?: string): void {
    let depth = 0
    while (i < src.length) {
      const c = src[i]
      if (until && c === until && depth === 0) return
      if (c === '{') depth++
      else if (c === '}') depth--
      if (c === '/' && src[i + 1] === '/') {
        while (i < src.length && src[i] !== '\n') i++
      } else if (c === '/' && src[i + 1] === '*') {
        const end = src.indexOf('*/', i + 2)
        i = end === -1 ? src.length : end + 2
      } else if (c === "'" || c === '"') quoted(c)
      else if (c === '`') template()
      else i++
    }
  }

  code()
  return out
}
