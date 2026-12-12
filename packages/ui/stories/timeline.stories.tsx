import { TimelineFindBar, TimelineViewport } from '@batonai/ui/components';
import type { Meta, StoryObj } from '@storybook/react-vite';

const meta: Meta<typeof TimelineViewport> = {
  title: 'Workspace/Timeline',
  component: TimelineViewport,
};

export default meta;

type Story = StoryObj<typeof TimelineViewport>;

const noop = () => undefined;

export const Default: Story = {
  render: () => (
    <div className="flex h-[420px] flex-col border border-border bg-background">
      <TimelineFindBar
        open={true}
        query="migration"
        matchCount={2}
        activeMatchIndex={0}
        labels={{
          placeholder: 'Find in conversation',
          previous: 'Previous',
          next: 'Next',
          close: 'Close',
        }}
        onQueryChange={noop}
        onPrevious={noop}
        onNext={noop}
        onClose={noop}
      />
      <TimelineViewport
        hasOlder={true}
        labels={{
          loadOlder: 'Load earlier turns',
          loadingOlder: 'Loading...',
          jumpToBottom: 'Jump to bottom',
        }}
        onLoadOlder={noop}
      >
        <div className="rounded-xl border border-border bg-card p-3 text-sm">
          User: Start the UI migration plan.
        </div>
        <div className="text-sm text-foreground">
          Assistant: Starting Phase 2-3 timeline and composer implementation.
        </div>
      </TimelineViewport>
    </div>
  ),
};
