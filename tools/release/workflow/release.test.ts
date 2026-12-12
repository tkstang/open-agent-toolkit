import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import {
  chmodSync,
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';

function candidate(t: TestContext) {
  const cwd = mkdtempSync(join(tmpdir(), 'oat-release-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const bin = join(cwd, 'bin');
  mkdirSync(bin);
  // No inherited Git context, credentials, or fallback to a real package manager.
  symlinkSync(process.execPath, join(bin, 'node'));
  symlinkSync(
    execFileSync('which', ['git'], { encoding: 'utf8' }).trim(),
    join(bin, 'git'),
  );
  const stub = join(bin, 'package-manager.ts');
  copyFileSync(join(import.meta.dirname, 'package-manager.fixture.ts'), stub);
  chmodSync(stub, 0o755);
  for (const tool of ['pnpm', 'npm']) symlinkSync(stub, join(bin, tool));

  const env = { HOME: cwd, PATH: bin, TMPDIR: cwd };
  function git(...args: string[]) {
    return execFileSync('git', args, { cwd, env, encoding: 'utf8' }).trim();
  }
  git('init', '-q');
  function commit() {
    git(
      '-c',
      'user.name=Test',
      '-c',
      'user.email=test@example.org',
      'commit',
      '--allow-empty',
      '-qm',
      'fixture',
    );
    return git('rev-parse', 'HEAD');
  }
  const previous = commit();
  const sha = commit();
  git('update-ref', 'refs/remotes/origin/main', sha);
  git('update-ref', 'refs/tags/v1.2.3', sha);
  for (const dir of [
    'cli',
    'control-plane',
    'docs-config',
    'docs-theme',
    'docs-transforms',
  ]) {
    mkdirSync(join(cwd, 'packages', dir), { recursive: true });
    writeFileSync(
      join(cwd, 'packages', dir, 'package.json'),
      JSON.stringify({ name: `@open-agent-toolkit/${dir}`, version: '1.2.3' }),
    );
  }
  const output = join(cwd, 'output');
  writeFileSync(output, 'prior=value\n');
  writeFileSync(join(cwd, 'calls'), '');
  function invoke(file: string, overrides: Record<string, string> = {}) {
    return spawnSync(process.execPath, [join(import.meta.dirname, file)], {
      cwd,
      encoding: 'utf8',
      env: {
        ...env,
        GITHUB_OUTPUT: output,
        RELEASE_TAG: 'v1.2.3',
        GITHUB_REF: 'refs/heads/main',
        CANDIDATE_SHA: sha,
        ...overrides,
      },
    });
  }
  return {
    cwd,
    invoke,
    git,
    sha,
    previous,
    output: () => readFileSync(output, 'utf8'),
    calls: () => readFileSync(join(cwd, 'calls'), 'utf8'),
  };
}

test('manual resolution appends only existing literal tags', (t) => {
  const repo = candidate(t);
  for (const [tag, diagnostic] of [
    ['1.2.3', /Expected a release tag/],
    ['v1.2.4', /git rev-parse failed/],
    ['v1.2.3^', /git check-ref-format failed/],
    ['v1.2.3\nother=value', /git check-ref-format failed/],
  ] as const) {
    const result = repo.invoke('resolve-tag.ts', { RELEASE_TAG: tag });
    assert.equal(result.status, 1, tag);
    assert.match(result.stderr, diagnostic);
  }
  const result = repo.invoke('resolve-tag.ts');
  assert.equal(result.status, 0, result.stderr);
  assert.equal(repo.output(), 'prior=value\nrelease_tag=v1.2.3\n');
});

test('binds a historical tag to its SHA, with no candidate-owned helpers', (t) => {
  const repo = candidate(t);
  const result = repo.invoke('validate.ts');
  assert.equal(result.status, 0, result.stderr);
  assert.equal(repo.output(), `prior=value\nsha=${repo.sha}\n`);
});

test('rejects a different checkout, a commit outside main, and version drift before emitting SHA', (t) => {
  const repo = candidate(t);
  repo.git('update-ref', 'refs/tags/v1.2.3', repo.previous);
  assert.match(repo.invoke('validate.ts').stderr, /HEAD does not match/);
  repo.git('update-ref', 'refs/tags/v1.2.3', repo.sha);
  repo.git('update-ref', 'refs/remotes/origin/main', repo.previous);
  assert.match(repo.invoke('validate.ts').stderr, /merge-base failed/);
  repo.git('update-ref', 'refs/remotes/origin/main', repo.sha);
  writeFileSync(
    join(repo.cwd, 'packages/cli/package.json'),
    '{"name":"@open-agent-toolkit/cli","version":"1.2.2"}',
  );
  assert.match(repo.invoke('validate.ts').stderr, /does not match cli version/);
  assert.equal(repo.output(), 'prior=value\n');
});

test('publication requires main and the validated SHA before any package command', (t) => {
  const repo = candidate(t);
  assert.match(
    repo.invoke('publish.ts', { GITHUB_REF: 'refs/heads/topic' }).stderr,
    /only from main/,
  );
  assert.match(
    repo.invoke('publish.ts', { CANDIDATE_SHA: repo.previous }).stderr,
    /validated SHA/,
  );
  assert.equal(repo.calls(), '');
});

test('repacks in order and skips an existing version on retry without resolving the tag again', (t) => {
  const repo = candidate(t);
  repo.git('update-ref', 'refs/tags/v1.2.3', repo.previous);
  const result = repo.invoke('publish.ts');
  assert.equal(result.status, 0, result.stderr);
  const calls = repo.calls().replaceAll('@open-agent-toolkit/', '');
  assert.deepEqual(
    [...calls.matchAll(/npm view (\S+) version/g)].map((m) => m[1]),
    [
      'control-plane@1.2.3',
      'docs-transforms@1.2.3',
      'docs-config@1.2.3',
      'docs-theme@1.2.3',
      'cli@1.2.3',
    ],
  );
  assert.deepEqual(
    [...calls.matchAll(/npm publish --access public .*\/([^/]+\.tgz)/g)].map(
      (m) => m[1],
    ),
    ['control-plane.tgz', 'docs-config.tgz', 'docs-theme.tgz', 'cli.tgz'],
  );
});

for (const [failure, diagnostic] of [
  ['pack', /pnpm --filter failed/],
  ['empty', /Expected one archive/],
  ['lookup', /Could not determine.*exit 1, E401/],
  ['publish', /npm publish failed/],
] as const) {
  test(`stops and removes temporary archives on ${failure} failure`, (t) => {
    const repo = candidate(t);
    const result = repo.invoke('publish.ts', { FAIL: failure });
    assert.equal(result.status, 1);
    assert.match(result.stderr, diagnostic);
    assert.doesNotMatch(repo.calls(), /docs-transforms/);
    if (failure === 'publish') {
      assert.match(result.stderr, /E403 publication denied/);
    } else {
      assert.doesNotMatch(repo.calls(), /npm publish/);
    }
    assert.deepEqual(
      readdirSync(repo.cwd).filter((name) => name.startsWith('oat-publish-')),
      [],
    );
  });
}
