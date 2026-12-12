import assert from 'node:assert/strict';

import {
  output,
  publicPackages,
  releaseTag,
  run,
  tagCommit,
} from './release.ts';

const tag = releaseTag();
const head = run('git', ['rev-parse', '--verify', 'HEAD']);
assert(
  /^[0-9a-f]{40}$/.test(head) && head === tagCommit(tag),
  'HEAD does not match release tag',
);
run('git', ['merge-base', '--is-ancestor', head, 'refs/remotes/origin/main']);
publicPackages(tag);
output('sha', head);
console.log(`Validated ${tag} at ${head}`);
