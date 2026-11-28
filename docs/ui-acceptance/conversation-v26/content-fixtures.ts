export const patch = [
  '@@ -100,6 +100,8 @@ export const ConversationToolEntry',
  ' const files = data.changes.map((edit) => {',
  '-  const stats = lookupCachedStats(loadedChanges, edit.path);',
  '-  return { path: edit.path, stats };',
  '+  const stats = countDiffLines(edit.diff)',
  '+    ?? lookupCachedStats(loadedChanges, edit.path);',
  '+  return { path: edit.path, kind: edit.kind, stats };',
  ' });',
  '@@ -120,1 +122,18 @@',
  ...Array.from({ length: 18 }, (_, i) => `+// recorded change ${i + 1}`),
].join('\n');
export const code =
  "export function resolveCodeSurface(appearance: CodeAppearance) {\n  return appearance === 'card' ? 'bg-code ring-shadow-divider' : '';\n}\n// Virtualizes rows automatically beyond 80 lines\nexport const CODE_VIRTUAL_THRESHOLD = 80;";
export const markdown =
  '**Why frameless code blocks blended into prose**\n\nReply code blocks use subtle surface contrast so answers stay scannable:\n- Defined in tokens via `ring-shadow-divider` at [code-block.tsx:94](file:///repo/code-block.tsx:94)\n\n> Clicking any workspace file path opens the side preview or shows an access error toast.\n\n| Surface Role | Token | Type / Leading |\n| --- | --- | --- |\n| Reply prose | `text-conversation` | `14.5px / 23.5px (1.62)` |\n| Reply code block | `bg-code · ring-shadow` | `13px / 20px (Menlo)` |\n\n```typescript title="packages/ui/src/components/code-block/code-block.tsx" start=92 highlight=93\n' +
  code +
  '\n```';
export const delegations = [
  {
    title: 'Audit daemon store transaction boundaries',
    summary: 'Reading internal/modules/agentconversation/internal/data…',
    provider: 'Claude Code',
    status: 'running',
    timestamp: '34s',
  },
  {
    title: 'Generate SQLite migration & error codes',
    summary: 'Needs your confirmation: Run make gen-codes',
    provider: 'Codex',
    status: 'pending',
  },
  {
    title: 'Verify Storybook light/dark contrast',
    summary: 'Checked 14 transcript stories in headless Chromium',
    provider: 'Antigravity',
    status: 'completed',
    timestamp: '1m 12s',
  },
  {
    title: 'Run full integration benchmark',
    summary: 'Child session stopped: provider rate limit exceeded',
    provider: 'Claude Code',
    status: 'failed',
  },
  {
    title: 'Backfill legacy session fixtures',
    summary: 'Stopped by parent conversation (ErrCancelledByParent)',
    provider: 'Codex',
    status: 'interrupted',
  },
] as const;
