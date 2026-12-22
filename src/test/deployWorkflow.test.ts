// @vitest-environment node
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// The deploy workflow's security rules (L2 and L5), checked as text so no
// YAML parser is needed. Indentation is the workflow's own: jobs at 2 spaces, steps at 6.
const ROOT = join(import.meta.dirname, '..', '..')
const workflow = readFileSync(join(ROOT, '.github', 'workflows', 'deploy.yml'), 'utf8').replace(/\r\n/g, '\n')

/** The text of one job, from its "  name:" line to the next job or the end. */
function job(name: string): string {
  const start = workflow.indexOf(`\n  ${name}:\n`)
  expect(start, `job ${name}`).toBeGreaterThan(-1)
  const rest = workflow.slice(start + 1)
  const next = rest.slice(1).search(/\n {2}[a-z][\w-]*:\n/)
  return next === -1 ? rest : rest.slice(0, next + 1)
}

/** The top-level block (before "jobs:"). */
const top = workflow.slice(0, workflow.indexOf('\njobs:\n'))

describe('deploy workflow permissions (L5)', () => {
  it('gives the whole workflow read access to the code only', () => {
    const block = top.slice(top.indexOf('\npermissions:\n')).split('\n\n')[0]
    expect(block.trim().split('\n')).toEqual(['permissions:', '  contents: read'])
  })

  it('gives Pages and OIDC write only to the deploy job', () => {
    expect(job('build')).not.toMatch(/pages: write|id-token: write/)
    expect(job('deploy')).toMatch(/\n {4}permissions:\n {6}pages: write\n {6}id-token: write\n/)
  })
})

describe('deploy workflow actions (L5)', () => {
  const uses = [...workflow.matchAll(/uses: (\S+)(.*)/g)]

  it('pins every action to a full commit SHA, with its tag in a comment', () => {
    expect(uses.length).toBeGreaterThanOrEqual(4)
    for (const [line, ref, comment] of uses) {
      expect(ref, line).toMatch(/^[\w.-]+\/[\w.-]+@[0-9a-f]{40}$/)
      expect(comment, line).toMatch(/^ # v\d+(\.\d+)*$/)
    }
  })

  it('has Dependabot keep the pinned actions up to date every week', () => {
    const path = join(ROOT, '.github', 'dependabot.yml')
    expect(existsSync(path)).toBe(true)
    const text = readFileSync(path, 'utf8')
    expect(text).toMatch(/package-ecosystem: "?github-actions"?/)
    expect(text).toMatch(/interval: "?weekly"?/)
  })
})

describe('deploy workflow board key check (L2)', () => {
  const build = job('build')

  it('refuses a secret BOARD_KEY in a step before the build, reading it through env', () => {
    const check = build.indexOf('- name: Refuse a secret board key')
    expect(check).toBeGreaterThan(-1)
    expect(check).toBeLessThan(build.indexOf('npm run build'))
    const step = build.slice(check).split(/\n {6}- /)[0]
    expect(step).toMatch(/env:\n {10}KEY: \$\{\{ secrets\.BOARD_KEY \}\}/)
    expect(step).toMatch(/run: node scripts\/check-board-key\.mjs/)
  })

  it('reads BOARD_KEY as a secret in both steps, so a mistaken secret key is masked in the log', () => {
    expect(build).toMatch(/VITE_BOARD_KEY: \$\{\{ secrets\.BOARD_KEY \}\}/)
    expect(build).toMatch(/VITE_BOARD_URL: \$\{\{ vars\.BOARD_URL \}\}/)
    expect([...workflow.matchAll(/secrets\.BOARD_KEY/g)]).toHaveLength(2)
    expect(workflow).not.toContain('vars.BOARD_KEY')
  })

  it('never puts ${{ }} inside a run command', () => {
    const runs = [...workflow.matchAll(/\brun: (\|\n(?: {10,}.*\n?)+|.*)/g)].map((m) => m[1])
    expect(runs.length).toBeGreaterThan(0)
    for (const run of runs) expect(run).not.toContain('${{')
  })

  const runCheck = (key: string | undefined) => {
    try {
      execFileSync(process.execPath, [join(ROOT, 'scripts', 'check-board-key.mjs')], {
        env: key === undefined ? {} : { KEY: key },
        stdio: 'pipe',
      })
      return 0
    } catch (err) {
      return (err as { status: number }).status
    }
  }

  it('lets an empty, publishable or anon key through and stops a secret one', () => {
    const b64url = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url')
    const jwt = (payload: unknown) => `${b64url({ alg: 'HS256' })}.${b64url(payload)}.sig`
    expect(runCheck(undefined)).toBe(0)
    expect(runCheck('')).toBe(0)
    expect(runCheck('sb_publishable_abc123')).toBe(0)
    expect(runCheck(jwt({ role: 'anon' }))).toBe(0)
    expect(runCheck('sb_secret_abc123')).toBe(1)
    expect(runCheck(jwt({ role: 'service_role' }))).toBe(1)
    expect(runCheck('eyJ.not-json.sig')).toBe(1)
  })
})
