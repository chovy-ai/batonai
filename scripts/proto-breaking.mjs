import { execFileSync } from 'node:child_process';

const ref = process.env.PROTO_BASE ?? 'HEAD';
execFileSync('git', ['rev-parse', '--verify', ref], { stdio: 'ignore' });
execFileSync('buf', ['breaking', '--against', `../.git#ref=${ref},subdir=proto`], {
  cwd: 'proto',
  stdio: 'inherit',
});
