import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, unlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { expect, it } from 'vitest'

it('checks all docs on disk but only indexed paths before commit', () => {
  const cwd = mkdtempSync(join(tmpdir(), 'lint-docs-'))
  const git = (...args: string[]) => execFileSync('git', args, { cwd })
  const lint = (...args: string[]) =>
    spawnSync(process.execPath, [resolve('scripts/lint-docs.mjs'), ...args], { cwd, encoding: 'utf8' })
  try {
    git('init', '--quiet')
    mkdirSync(join(cwd, 'docs/sub dir'), { recursive: true })
    writeFileSync(join(cwd, 'docs/sub dir/art.md'), '')
    writeFileSync(join(cwd, '.gitignore'), '*.log\n')
    writeFileSync(join(cwd, 'outside.json'), '')
    git('add', '.')
    expect(lint().status).toBe(0)

    const invalid = ['note.MD', 'sub dir/no extension', 'sub dir/study.html', 'hidden.log', 'art.md.svg']
    for (const file of invalid) writeFileSync(join(cwd, 'docs', file), '')
    const disk = lint()
    expect(disk.status).toBe(1)
    for (const file of invalid) expect(disk.stderr).toContain('docs/' + file)
    expect(lint('--staged').status).toBe(0)

    const study = 'docs/sub dir/study.html'
    git('add', study)
    unlinkSync(join(cwd, study))
    const staged = lint('--staged')
    expect(staged.status).toBe(1)
    expect(staged.stderr).toContain(study)
    expect(staged.stderr).not.toContain('note.MD')
    git('add', '-u')
    expect(lint('--staged').status).toBe(0)

    // Use index mode so Windows hosts do not need symlink privileges.
    const blob = git('rev-parse', ':outside.json').toString().trim()
    git('update-index', '--add', '--cacheinfo', `120000,${blob},docs/link.md`)
    expect(lint('--staged').status).toBe(1)
  } finally {
    rmSync(cwd, { recursive: true, force: true })
  }
})
