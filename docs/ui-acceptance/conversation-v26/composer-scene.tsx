import {
  Button,
  type ComposerModelValue,
  ConversationComposer,
  ConversationWelcome,
} from '@batonai/ui/components';
import { Folder, GitBranch, PanelRight } from '@batonai/ui/icons';
import { useMemo, useState } from 'react';
import {
  commands,
  contextWindows,
  noop,
  permission,
  providers,
  references,
  tier,
} from '../../../packages/ui/browser/alignment/fixtures';

import { attachments, quotes } from './media-fixtures';

const overflowLines = [
  '- Verify crisp 0.5px shadow rings on Windows & macOS HiDPI screens',
  '- Ensure IME Enter never triggers send; Cmd+Enter still submits',
  '- Lock outer height once editor reaches `max-h-51 (204px)`',
  '- Enable inner vertical scroll (`overscroll-contain`) with no bleed',
  '- Render a subtle 18px top fade whenever scrolled away from top',
  '- Use a 3px muted scrollbar track to avoid harsh visual splits',
  '- Collapse pastes ≥ 5,000 chars or 1,000 lines into `PASTED` card',
  '- Keep ≥ 45% transcript height visible at 1440×900 baseline',
  '- Update @message-composer.tsx and @textarea.tsx tests',
];

const drafts: Record<string, string> = {
  // The source shows a scrolled excerpt, not the complete draft. Surround it with
  // real lines so native scrolling, clipping and the scrollbar are exercised.
  overflow: [
    ...Array.from(
      { length: 14 },
      (_, i) => `Requirement ${i + 1}: retain the desktop composer dimensions.`,
    ),
    ...overflowLines,
    ...Array.from(
      { length: 4 },
      (_, i) => `Validation ${i + 1}: verify the unchanged toolbar position.`,
    ),
  ].join('\n'),
  attachments:
    'Using the pasted CI log, screenshot, 18s repro clip, and `tokens.css`,\nfind the Storybook timeout cause and verify 74px card alignment.',
  quotes:
    'Apply both quoted decisions to @packages/ui and add light/dark\nStorybook states, keeping quotes collapsed in the pill.',
  short: 'Soften the tray hairline.',
  medium:
    'Update the composer hierarchy to match Mac 14" scale:\n1. Outer context tray uses a 38px strip with soft elevation\n2. Inner card uses shared .ring-shadow-composer (no outline)\n3. Verify contrast in @tokens.css for light & dark themes',
  long: 'Refactor the desktop composer into an auto-sizing composite:\n- Keep default editor at `min-h: 52px` (~2 lines) with zero jump\n- Expand smoothly upward via `field-sizing: content` as text grows\n- Keep bottom 46px toolbar pinned while top 38px context rises\n- Keep quote pill @composer-quote-pill.tsx outside editor cap\n- Hide scrollbar before max height so long prompts stay legible\n- Add light & dark Storybook height-ladder cases after edits',
  running:
    'Once this pass finishes, run `pnpm typecheck` and\nthe UI boundary checks across @packages/ui:\n- Verify light & dark ring contrast at 2x scale\n- Fix any violations without pausing to ask.',
};

export function ComposerScene({ variant = 'short' }: { variant?: string }) {
  const [value, setValue] = useState(drafts[variant] ?? '');
  const [model, setModel] = useState<ComposerModelValue>({
    providerId: 'claude',
    modelId: '1',
    effort: 'high',
  });
  const selection = useMemo(
    () => ({
      providers,
      value: model,
      onValueChange: setModel,
      permissionMode: permission,
      serviceTier: tier,
      contextWindows,
    }),
    [model],
  );
  const usage = useMemo(
    () => ({
      context: { usedTokens: variant === 'welcome' ? 0 : 76000, limitTokens: 200000 },
      windows: [
        {
          id: 'five-hour',
          label: '5-hour window',
          usedPercent: 38,
          resetsAt: '2026-11-28T18:00:00+08:00',
        },
      ],
      weeklyQuota: { remainingPercent: 84, resetAt: '2026-12-03T18:00:00+08:00' },
      compact: { disabled: false, onActivate: noop },
    }),
    [variant],
  );
  const action = useMemo(
    () => ({
      label: variant === 'running' ? 'Stop' : 'Send',
      intent: variant === 'running' ? ('stop' as const) : ('send' as const),
      status: variant === 'welcome' ? ('disabled' as const) : ('ready' as const),
      onActivate: noop,
    }),
    [variant],
  );
  const queue = useMemo(
    () =>
      variant === 'running'
        ? { label: 'Queue', status: 'ready' as const, onActivate: noop }
        : undefined,
    [variant],
  );
  const composer = (
    <ConversationComposer
      label="Compose"
      value={value}
      onValueChange={setValue}
      placeholder="Describe what you want to build, @ to reference files or skills, / for commands"
      model={selection}
      references={references}
      commands={commands}
      usage={usage}
      onFilesAdded={noop}
      attachments={variant === 'attachments' ? attachments : undefined}
      onRemoveAttachment={noop}
      onRestorePaste={noop}
      quotes={variant === 'quotes' ? quotes : undefined}
      onRemoveQuoteItem={noop}
      onClearQuotes={noop}
      onJumpToQuote={noop}
      submitAction={action}
      secondaryAction={queue}
      header={
        variant === 'running' || variant === 'quotes' ? undefined : (
          <>
            <Button variant="tray" size="xs">
              <Folder className="size-3.75" size={15} />
              new-multica
            </Button>
            <Button variant="tray" size="xs">
              <GitBranch className="size-3.75" size={15} />
              <span className="font-mono">
                {variant === 'welcome'
                  ? 'codex/devin-ui-architec...'
                  : 'codex/devin-ui-architecture'}
              </span>
            </Button>
          </>
        )
      }
    />
  );
  if (variant === 'welcome') {
    return (
      <ConversationWelcome
        title="Ready when you are. What shall we build?"
        headerAction={
          <Button variant="subtle" size="icon-sm" aria-label="Open inspector">
            <PanelRight />
          </Button>
        }
        composer={composer}
      />
    );
  }
  return (
    <main
      data-slot="composer-scene"
      style={{
        width: 648,
        margin: 40,
        marginTop: variant === 'quotes' ? 400 : 40,
        background: 'var(--baton-surface-canvas)',
      }}
    >
      {composer}
    </main>
  );
}
