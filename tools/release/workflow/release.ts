import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { appendFileSync, readFileSync } from 'node:fs';

// Use the workflow's release contract even when the candidate predates these scripts.
const publishOrder = [
  'control-plane',
  'docs-transforms',
  'docs-config',
  'docs-theme',
  'cli',
];

export function run(command: string, args: string[]): string {
  const result = spawnSync(command, args, {
    encoding: 'utf8',
    // Capture Git values only. Stream pack and publish logs without a buffer limit.
    stdio: ['ignore', command === 'git' ? 'pipe' : 'inherit', 'inherit'],
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(
      `${command} ${args[0]} failed (${result.signal ?? result.status})`,
    );
  }
  return result.stdout?.trim() ?? '';
}

export function releaseTag(): string {
  const tag = process.env.RELEASE_TAG;
  assert(
    tag && /^v[0-9]/.test(tag),
    'Expected a release tag starting with v and a digit',
  );
  run('git', ['check-ref-format', `refs/tags/${tag}`]);
  return tag;
}

export function tagCommit(tag: string): string {
  return run('git', [
    'rev-parse',
    '--verify',
    '--end-of-options',
    `refs/tags/${tag}^{commit}`,
  ]);
}

export function output(key: string, value: string) {
  const file = process.env.GITHUB_OUTPUT;
  assert(file && value && !/[\r\n]/.test(value), 'Invalid workflow output');
  appendFileSync(file, `${key}=${value}\n`);
}

export function publicPackages(tag: string) {
  return publishOrder.map((dir) => {
    const name = `@open-agent-toolkit/${dir}`;
    const manifest = JSON.parse(
      readFileSync(`packages/${dir}/package.json`, 'utf8'),
    );
    assert(manifest.name === name, `Unexpected package name in ${dir}`);
    assert(
      manifest.version === tag.slice(1),
      `Release tag does not match ${dir} version`,
    );
    return name;
  });
}
