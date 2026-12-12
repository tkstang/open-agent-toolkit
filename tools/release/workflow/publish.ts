import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { publicPackages, releaseTag, run } from './release.ts';

function alreadyPublished(spec: string, version: string): boolean {
  const result = spawnSync('npm', ['view', spec, 'version', '--json'], {
    encoding: 'utf8',
  });
  if (result.error) throw result.error;
  if (result.signal) throw new Error(`npm view terminated by ${result.signal}`);
  let response;
  try {
    response = JSON.parse(result.stdout);
  } catch {
    throw new Error(
      `Invalid npm view response for ${spec} (exit ${result.status})`,
    );
  }
  if (result.status === 0 && response === version) return true;
  const code = response?.error?.code;
  if (result.status !== 0 && code === 'E404') return false;
  // Keep registry-provided prose and credentials out of CI logs.
  const detail =
    typeof code === 'string' && /^E[A-Z0-9_]{1,32}$/.test(code)
      ? `, ${code}`
      : '';
  throw new Error(
    `Could not determine whether ${spec} exists on npm (exit ${result.status}${detail})`,
  );
}

assert(process.env.GITHUB_REF === 'refs/heads/main', 'Publish only from main');
const sha = process.env.CANDIDATE_SHA;
assert(
  sha &&
    /^[0-9a-f]{40}$/.test(sha) &&
    run('git', ['rev-parse', 'HEAD']) === sha,
  'Checkout does not match validated SHA',
);
const tag = releaseTag();
const version = tag.slice(1);
for (const name of publicPackages(tag)) {
  const spec = `${name}@${version}`;
  const dir = mkdtempSync(join(tmpdir(), 'oat-publish-'));
  try {
    run('pnpm', ['--filter', name, 'pack', '--pack-destination', dir]);
    const archives = readdirSync(dir).filter((file) => file.endsWith('.tgz'));
    const [archive] = archives;
    assert(
      archive && archives.length === 1,
      `Expected one archive for ${name}`,
    );
    if (alreadyPublished(spec, version)) {
      console.log(`Skipping existing ${spec}`);
    } else {
      run('npm', ['publish', '--access', 'public', join(dir, archive)]);
      console.log(`Published ${spec}`);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
