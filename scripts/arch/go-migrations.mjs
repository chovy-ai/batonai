import { execFileSync } from 'node:child_process';

const directory = 'daemon/internal/platform/store/migrations/';

function git(args) {
  return execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

export function checkGoMigrations(reject) {
  let revisions;
  try {
    revisions = [git(['merge-base', 'HEAD', 'origin/main']), 'HEAD'];
  } catch {
    reject(
      'GO-MIGRATE',
      directory,
      1,
      'Cannot find the merge base of HEAD and origin/main to compare committed migrations.\nFix: Fetch origin/main and its history before checking migrations. See docs/architecture.md §9.3.10.',
    );
    return;
  }
  const changed = new Set();
  for (const revision of revisions) {
    const files = git([
      'diff',
      '--name-only',
      '--no-renames',
      '--diff-filter=DMRT',
      revision,
      '--',
      directory,
    ]);
    for (const file of files.split('\n')) {
      if (file.endsWith('.sql')) {
        changed.add(file);
      }
    }
  }
  for (const file of changed) {
    reject(
      'GO-MIGRATE',
      file,
      1,
      `${file} changes or deletes a committed migration.\nFix: Restore the committed migration and add a new numbered migration. See docs/architecture.md §9.3.10.`,
    );
  }
}
