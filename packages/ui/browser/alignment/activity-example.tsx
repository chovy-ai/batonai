import { i18n } from '@batonai/ui';
import {
  ConversationCompactionDivider,
  ConversationFileChangeEntry,
  ConversationMarkdown,
  ConversationMessage,
  ConversationNotice,
  ConversationSelection,
  ConversationToolDetails,
  ConversationTurnNavigator,
  ConversationWorkTimeline,
  ConversationWorkToggle,
} from '@batonai/ui/components';
import { Check, Sparkle, Wrench } from '@batonai/ui/icons';
import { useLayoutEffect, useState } from 'react';
import { noop } from './fixtures';

const turns = [
  { id: '1', summary: 'Align desktop shell' },
  { id: '2', summary: 'Refine conversation composer' },
  {
    id: '3',
    summary: 'Fix top project filter sync',
    detail: 'Unified context persistence & reset…',
  },
  { id: '4', summary: 'Verify UI components' },
  { id: '5', summary: 'Run visual regression checks' },
];
const changes = [
  { path: 'apps/desktop/src/renderer/app-top-bar.tsx', stats: { additions: 18, deletions: 6 } },
];

export function AlignmentActivity() {
  const [open, setOpen] = useState(false);
  useLayoutEffect(() => {
    i18n.setLocale('en-US');
  }, []);
  return (
    <main className="min-h-screen bg-background p-5">
      <div className="grid w-[592px] gap-8">
        <ConversationWorkToggle
          label="Worked for 1m 24s"
          summary="Edited workspace files, ran checks, and searched code"
          timestamp="22:15"
          icon={<Wrench />}
          open={open}
          onOpenChange={setOpen}
        />
        <div data-alignment="work-details">
          <ConversationWorkToggle label="Worked for 1m 24s" open onOpenChange={noop} />
          <ConversationWorkTimeline>
            <ConversationToolDetails
              title="Thought"
              detail="Trace how ConversationChromeContext passes state…"
              icon={<Sparkle />}
              output="Keep the conversation and composer in one shared column."
            />
            <ConversationToolDetails
              title="read_file"
              monospaceTitle
              summary={<Check size={9.5} className="text-success-foreground" />}
              icon={<Wrench />}
              detail="apps/desktop/src/renderer/app-top-bar.tsx"
              output="ConversationChromeContext supplies the current project."
            />
            <ConversationToolDetails
              title="Shell"
              summary={<span className="text-success-foreground">Passed</span>}
              outputPreview="✓ ui-configuration-service.test.ts · 1 passed (412ms)"
              command="pnpm --filter @batonai/desktop test ui-configuration"
              output="✓ ui-configuration-service.test.ts · 1 passed (412ms)"
            />
            <ConversationFileChangeEntry files={changes} onOpenFile={noop} />
            <ConversationCompactionDivider label="Compacted conversation context" />
          </ConversationWorkTimeline>
        </div>
        <ConversationNotice
          text="Subagent finished · Updated UI tokens"
          actionLabel="View"
          onAction={noop}
        />
        <div className="relative h-40">
          <ConversationTurnNavigator items={turns} activeId="3" onLocate={noop} />
        </div>
        <div className="h-48">
          <ConversationSelection onQuote={noop} onSide={noop}>
            <ConversationMessage label="Agent reply">
              <div data-conversation-quote-source="toolbar-example">
                <ConversationMarkdown text="The toolbar now follows the selected text without shifting the conversation." />
              </div>
            </ConversationMessage>
          </ConversationSelection>
        </div>
      </div>
    </main>
  );
}
