import { i18n } from '@batonai/ui';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useLayoutEffect } from 'react';
import { AlignmentActivity } from './alignment/activity-example';
import { AlignmentCommandPalette } from './alignment/command-palette-example';
import { AlignmentComposer } from './alignment/composer-example';
import { AlignmentInspector } from './alignment/inspector-example';
import { AlignmentOverlay } from './alignment/overlay-example';
import { AlignmentTranscript } from './alignment/transcript-example';

const meta = {
  title: 'Validation/Design Alignment',
  parameters: { layout: 'fullscreen' },
} satisfies Meta;
export default meta;

function ComposerFrame({ variant }: { variant: string }) {
  useLayoutEffect(() => {
    i18n.setLocale('en-US');
  }, []);
  return (
    <main data-alignment="composer" className="min-h-screen bg-background p-5">
      <div style={{ width: 568, paddingTop: variant === 'quotes' ? 340 : 0 }}>
        <AlignmentComposer variant={variant} />
      </div>
    </main>
  );
}
export const ComposerShort: StoryObj = { render: () => <ComposerFrame variant="short" /> };
export const ComposerMedium: StoryObj = { render: () => <ComposerFrame variant="medium" /> };
export const ComposerLong: StoryObj = { render: () => <ComposerFrame variant="long" /> };
export const ComposerMax: StoryObj = { render: () => <ComposerFrame variant="max" /> };
export const ComposerRunning: StoryObj = { render: () => <ComposerFrame variant="running" /> };
export const ComposerEmpty: StoryObj = { render: () => <ComposerFrame variant="empty" /> };

export const ComposerSlash: StoryObj = { render: () => <ComposerFrame variant="slash" /> };
export const ComposerMentions: StoryObj = { render: () => <ComposerFrame variant="mentions" /> };
export const ComposerQuotes: StoryObj = { render: () => <ComposerFrame variant="quotes" /> };

function TranscriptFrame({ variant, width }: { variant: string; width: number }) {
  useLayoutEffect(() => {
    i18n.setLocale('en-US');
  }, []);
  return (
    <main className="min-h-screen bg-background p-5">
      <div data-alignment={variant} style={{ width }}>
        <AlignmentTranscript variant={variant} />
      </div>
    </main>
  );
}
export const Resource: StoryObj = {
  render: () => <TranscriptFrame variant="resource" width={224} />,
};
export const UserMessage: StoryObj = {
  render: () => <TranscriptFrame variant="user-message" width={684} />,
};
export const Reply: StoryObj = { render: () => <TranscriptFrame variant="reply" width={684} /> };
export const Delegations: StoryObj = {
  render: () => <TranscriptFrame variant="delegations" width={592} />,
};
export const Questions: StoryObj = {
  render: () => <TranscriptFrame variant="questions" width={592} />,
};
export const Notices: StoryObj = {
  render: () => <TranscriptFrame variant="notices" width={592} />,
};

export const ComposerAttachments: StoryObj = {
  render: () => <ComposerFrame variant="attachments" />,
};

export const Activity: StoryObj = { render: () => <AlignmentActivity /> };
export const InspectorPanel: StoryObj = { render: () => <AlignmentInspector /> };
export const OverlayFocus: StoryObj = { render: () => <AlignmentOverlay /> };
export const CommandPalette: StoryObj = { render: () => <AlignmentCommandPalette /> };
