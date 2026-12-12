#!/usr/bin/env node
import assert from 'node:assert/strict';
import { appendFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';

const [, , command, name, ...args] = process.argv;
const tool = basename(process.argv[1]!);
appendFileSync('calls', `${tool} ${process.argv.slice(2).join(' ')}\n`);

if (tool === 'pnpm') {
  assert.equal(command, '--filter');
  assert.deepEqual(args.slice(0, 2), ['pack', '--pack-destination']);
  if (process.env.FAIL === 'pack') process.exit(1);
  if (process.env.FAIL !== 'empty') {
    writeFileSync(join(args[2]!, `${basename(name!)}.tgz`), '');
  }
} else if (command === 'view') {
  assert.deepEqual(args, ['version', '--json']);
  if (process.env.FAIL === 'lookup') {
    console.log('{"error":{"code":"E401"}}');
    process.exit(1);
  }
  if (name === '@open-agent-toolkit/docs-transforms@1.2.3') {
    console.log('"1.2.3"');
  } else {
    console.log('{"error":{"code":"E404"}}');
    process.exit(1);
  }
} else {
  assert.equal(command, 'publish');
  assert.equal(name, '--access');
  assert.equal(args[0], 'public');
  if (process.env.FAIL === 'publish') {
    console.error('npm error E403 publication denied');
    process.exit(1);
  }
}
