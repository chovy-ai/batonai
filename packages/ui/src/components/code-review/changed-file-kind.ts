export interface ChangedFileLineTotals {
  readonly additions: number;
  readonly deletions: number;
}

export interface PullRequestChangeBreakdown {
  readonly code: ChangedFileLineTotals;
  readonly tests: ChangedFileLineTotals;
  readonly mocks: ChangedFileLineTotals;
  readonly generated: ChangedFileLineTotals;
  readonly docs: ChangedFileLineTotals;
}

export type ChangedFileKind = keyof PullRequestChangeBreakdown;

const GENERATED_FILES = new Set([
  '.terraform.lock.hcl',
  'bun.lock',
  'bun.lockb',
  'cargo.lock',
  'composer.lock',
  'deno.lock',
  'flake.lock',
  'gemfile.lock',
  'go.sum',
  'gradle.lockfile',
  'mix.lock',
  'npm-shrinkwrap.json',
  'package-lock.json',
  'package.resolved',
  'packages.lock.json',
  'pdm.lock',
  'pipfile.lock',
  'pnpm-lock.yaml',
  'podfile.lock',
  'poetry.lock',
  'pubspec.lock',
  'uv.lock',
  'yarn.lock',
]);

const GENERATED_NAME =
  /(^zz_generated\.|\.generated\.|\.gen\.|\.(g|freezed)\.dart$|\.pb\.(gw\.)?go$|\.(pb|grpc)\.swift$|\.pb(grpc|enum|json|server)?\.dart$|_pb2(_grpc)?\.pyi?$|_pb\.(js|ts|d\.ts)$|\.pb\.(cc|h)$|\.min\.(js|css)$|\.([cm]?js|jsx|d\.[cm]?ts|css)\.map$)/i;
const GENERATED_DIRS = new Set(['__generated__', '_generated', 'generated']);

const MOCK_NAME = /(\.snap$|\.(mocks?|fixtures?|stubs?|fakes?)\.[^.]+$)/i;
const MOCK_PREFIX = /^([Mm]ocks?|[Ff]ixtures?|[Ss]tubs?|[Ff]akes?)([-_.A-Z]|$)/;
const MOCK_DIRS = new Set([
  '__fixtures__',
  '__mocks__',
  '__snapshots__',
  'fakes',
  'fixture',
  'fixtures',
  'mock',
  'mocks',
  'stubs',
  'testdata',
]);

const TEST_NAME =
  /(\.(test|spec|e2e|eval|stories)\.[^.]+$|\.(test|spec)-d\.[cm]?[jt]sx?$|\.cy\.[cm]?[jt]sx?$|_(tests?|spec)\.[^.]+$|^test_.+\.py$|^tests\.py$|^conftest\.py$|^(vitest|jest)\.setup\.[^.]+$)/i;
const CLASS_TEST_NAME = /(Tests?|Spec)\.(java|kt|kts|scala|groovy|cs|php|swift|m)$/;
const TEST_DIRS = new Set([
  '__tests__',
  '__test__',
  'cypress',
  'e2e',
  'evals',
  'spec',
  'specs',
  'test',
  'tests',
]);

const DOCS_NAME = /\.(md|mdx|markdown|rst|adoc|txt)$/i;
const NOT_DOCS_NAME = /^(requirements.*|constraints.*|CMakeLists|robots|llms)\.txt$/i;

export function classifyChangedFile(path: string): ChangedFileKind {
  const segments = path.split('/');
  const name = segments.pop() ?? '';
  const dirs = segments.map((segment) => segment.toLowerCase());
  const inDir = (set: ReadonlySet<string>): boolean => dirs.some((dir) => set.has(dir));
  if (
    GENERATED_FILES.has(name.toLowerCase()) ||
    GENERATED_NAME.test(name) ||
    inDir(GENERATED_DIRS)
  ) {
    return 'generated';
  }
  if (MOCK_NAME.test(name) || MOCK_PREFIX.test(name) || inDir(MOCK_DIRS)) {
    return 'mocks';
  }
  if (TEST_NAME.test(name) || CLASS_TEST_NAME.test(name) || inDir(TEST_DIRS)) {
    return 'tests';
  }
  if (DOCS_NAME.test(name) && !NOT_DOCS_NAME.test(name)) {
    return 'docs';
  }
  return 'code';
}

export function isTestChangedFile(path: string): boolean {
  const kind = classifyChangedFile(path);
  return kind === 'tests' || kind === 'mocks';
}

export function summarizeChangedFiles(
  files: ReadonlyArray<{
    readonly path: string;
    readonly additions: number;
    readonly deletions: number;
  }>,
): PullRequestChangeBreakdown {
  const counts = {
    code: { additions: 0, deletions: 0 },
    tests: { additions: 0, deletions: 0 },
    mocks: { additions: 0, deletions: 0 },
    generated: { additions: 0, deletions: 0 },
    docs: { additions: 0, deletions: 0 },
  };
  for (const file of files) {
    const bucket = counts[classifyChangedFile(file.path)];
    bucket.additions += file.additions;
    bucket.deletions += file.deletions;
  }
  return counts;
}
