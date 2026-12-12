import {
  AssistantCitationChip,
  Button,
  ComposerAttachButton,
  ComposerAttachments,
  ComposerBanner,
  ComposerEditor,
  ComposerShell,
  ComposerTriggerMenu,
  ContextChip,
  ContextChipAction,
  ContextChipLabel,
  PermissionModePicker,
  SharedTooltipProvider,
} from '@batonai/ui/components';
import {
  ChevronDown,
  CircleDashed,
  File,
  FileText,
  Folder,
  Gauge,
  GitMerge,
  GitPullRequestArrow,
  GitPullRequestClosed,
  GitPullRequestDraft,
  Image,
  Quote,
  Sparkles,
  Terminal,
  TriangleAlert,
  X,
} from '@batonai/ui/icons';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';

const meta: Meta<typeof ComposerShell> = {
  title: 'Workspace/Composer',
  component: ComposerShell,
  decorators: [
    (Story) => (
      <SharedTooltipProvider>
        <div className="min-h-64 bg-background p-8">
          <Story />
        </div>
      </SharedTooltipProvider>
    ),
  ],
};

export default meta;

type Story = StoryObj<typeof ComposerShell>;

const noop = () => undefined;

const PRIMARY_LABELS = {
  send: 'Send',
  stop: 'Stop generating',
  stopping: 'Stopping…',
  steer: 'Steer current turn',
  queue: 'Queue message',
  saveEdit: 'Save changes',
  steerTooltip: 'Click to steer, ⌘-click or Alt+Enter to queue',
  queueTooltip: 'Click to queue, ⌘-click or Alt+Enter to steer',
};

const PERMISSION_LABELS = {
  permissionMode: 'Permissions',
  permissionDefault: 'Ask',
  permissionAuto: 'Auto',
  permissionFullAccess: 'Full access',
};

export const Default: Story = {
  render: function DefaultStory() {
    const [text, setText] = useState(
      'Run /review on @packages/ui/src/tokens.css and @packages/ui/src/components/composer before merging.',
    );
    const [mode, setMode] = useState<'default' | 'auto' | 'full_access'>('auto');
    return (
      <ComposerShell
        attachments={
          <ComposerAttachments
            items={[
              {
                id: 'paste-1',
                name: 'pasted-log.txt',
                kind: 'pasted',
                meta: '240L · 14.6 KB',
                sizeBytes: 14_950,
                pastedText:
                  'Error: TS2322 Type mismatch in composer-editor.tsx\n  at packages/ui/src/components/composer/composer-editor.tsx:142:9\n  Expected ComposerMentionDescriptor[]',
              },
              {
                id: 'file-1',
                name: 'architecture-notes.md',
                kind: 'file',
                sizeBytes: 6_144,
              },
            ]}
            removeLabel="Remove attachment"
            onRemove={noop}
          />
        }
        editor={
          <ComposerEditor
            value={text}
            placeholder="Ask anything… Use @ for files or / for commands & skills"
            mentionPaths={[
              { path: 'packages/ui/src/tokens.css', kind: 'file' },
              { path: 'packages/ui/src/components/composer', kind: 'directory' },
            ]}
            skillNames={['review']}
            onChange={setText}
            onSubmit={noop}
          />
        }
        leadingActions={<ComposerAttachButton label="Attach file" onSelectFiles={noop} />}
        primaryActions={{
          isRunning: false,
          canSend: text.trim().length > 0,
          labels: PRIMARY_LABELS,
          onSubmit: noop,
          onInterrupt: noop,
        }}
        contextStrip={
          <>
            <div className="flex min-w-0 items-center gap-1.5">
              <Button
                variant="ghost"
                size="xs"
                className="h-6 max-w-64 gap-1.5 rounded-md px-1.5 font-normal text-foreground/70 hover:text-foreground dark:text-muted-foreground"
              >
                <Folder className="size-3.5 shrink-0 opacity-75" aria-hidden />
                <span className="truncate text-xs">batonai-main</span>
                <ChevronDown className="size-3 shrink-0 opacity-60" aria-hidden />
              </Button>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <span className="inline-flex h-6 items-center gap-1 rounded-md px-1.5 text-xs text-muted-foreground tabular-nums">
                <Gauge className="size-3 shrink-0 opacity-75" aria-hidden />
                <span>42%</span>
              </span>
              <PermissionModePicker value={mode} labels={PERMISSION_LABELS} onChange={setMode} />
            </div>
          </>
        }
      />
    );
  },
};

export const WithTriggerMenu: Story = {
  render: function WithTriggerMenuStory() {
    const [activeIndex, setActiveIndex] = useState(0);
    return (
      <div className="pt-8">
        <ComposerShell
          cwd="/Users/demo/batonai"
          triggerMenu={
            <ComposerTriggerMenu
              open={true}
              listId="story-cmd-listbox"
              activeIndex={activeIndex}
              ariaLabel="Commands and skills"
              emptyLabel="No matching command or skill."
              items={[
                {
                  id: 'cmd:compact',
                  label: '/compact',
                  description: 'Compact conversation context to free up tokens',
                  badge: 'Command',
                  kind: 'command',
                },
                {
                  id: 'cmd:clear',
                  label: '/clear',
                  description: 'Clear draft input',
                  badge: 'Command',
                  kind: 'command',
                },
                {
                  id: 'skill:review',
                  label: '/review',
                  description: 'Run structured code review across staged changes',
                  badge: 'Skill',
                  kind: 'skill',
                },
                {
                  id: 'skill:design-parity',
                  label: '/design-parity',
                  description: 'Verify Light and Dark visual parity against reference screenshots',
                  badge: 'Skill',
                  kind: 'skill',
                },
              ]}
              onActiveIndexChange={setActiveIndex}
              onSelect={noop}
            />
          }
          editor={
            <ComposerEditor
              value="/"
              placeholder="Ask anything…"
              triggerMenuOpen={true}
              suggestionListId="story-cmd-listbox"
              activeSuggestionId={`story-cmd-listbox-option-${activeIndex}`}
              onChange={noop}
              onSubmit={noop}
            />
          }
          leadingActions={<ComposerAttachButton label="Attach file" onSelectFiles={noop} />}
          primaryActions={{
            isRunning: false,
            canSend: false,
            labels: PRIMARY_LABELS,
            onSubmit: noop,
            onInterrupt: noop,
          }}
        />
      </div>
    );
  },
};

export const WithFileTriggerMenu: Story = {
  render: function WithFileTriggerMenuStory() {
    const [activeIndex, setActiveIndex] = useState(1);
    return (
      <div className="flex flex-col gap-6 pt-4">
        <ComposerShell
          cwd="/Users/demo/batonai"
          triggerMenu={
            <ComposerTriggerMenu
              open={true}
              listId="story-file-listbox"
              activeIndex={activeIndex}
              ariaLabel="Files and folders"
              emptyLabel="No matching files or folders."
              items={[
                {
                  id: 'path:packages/ui/src/components/composer',
                  label: 'composer',
                  value: 'packages/ui/src/components/composer',
                  description: 'packages/ui/src/components',
                  badge: 'Folder',
                  kind: 'directory',
                },
                {
                  id: 'path:packages/ui/src/components/composer/composer-editor.tsx',
                  label: 'composer-editor.tsx',
                  value: 'packages/ui/src/components/composer/composer-editor.tsx',
                  description: 'packages/ui/src/components/composer',
                  kind: 'file',
                },
                {
                  id: 'path:packages/ui/src/tokens.css',
                  label: 'tokens.css',
                  value: 'packages/ui/src/tokens.css',
                  description: 'packages/ui/src',
                  kind: 'file',
                },
              ]}
              onActiveIndexChange={setActiveIndex}
              onSelect={noop}
            />
          }
          editor={
            <ComposerEditor
              value="Inspect @packages/ui/src/comp"
              placeholder="Ask anything…"
              triggerMenuOpen={true}
              suggestionListId="story-file-listbox"
              activeSuggestionId={`story-file-listbox-option-${activeIndex}`}
              onChange={noop}
              onSubmit={noop}
            />
          }
          leadingActions={<ComposerAttachButton label="Attach file" onSelectFiles={noop} />}
          primaryActions={{
            isRunning: false,
            canSend: true,
            labels: PRIMARY_LABELS,
            onSubmit: noop,
            onInterrupt: noop,
          }}
        />
        <ComposerShell
          cwd="/Users/demo/batonai"
          triggerMenu={
            <ComposerTriggerMenu
              open={true}
              activeIndex={0}
              ariaLabel="Files and folders"
              emptyLabel="No matching files or folders."
              items={[]}
              onSelect={noop}
            />
          }
          editor={
            <ComposerEditor
              value="Inspect @nonexistent-file"
              placeholder="Ask anything…"
              onChange={noop}
              onSubmit={noop}
            />
          }
          leadingActions={<ComposerAttachButton label="Attach file" onSelectFiles={noop} />}
          primaryActions={{
            isRunning: false,
            canSend: true,
            labels: PRIMARY_LABELS,
            onSubmit: noop,
            onInterrupt: noop,
          }}
        />
      </div>
    );
  },
};

export const WithBannersAndDragActive: Story = {
  render: function WithBannersStory() {
    const [text, setText] = useState(
      'Update @packages/ui/src/components/composer/composer-shell.tsx with glass seam fallback.',
    );
    return (
      <div className="flex flex-col gap-6">
        <ComposerShell
          cwd="/Users/demo/batonai"
          attachedDrawers={
            <ComposerBanner
              variant="warning"
              density="comfortable"
              icon={<TriangleAlert className="size-3.5" aria-hidden />}
              label="Context window at 86%"
              description="Consider running /compact before starting a large refactor."
              dismissLabel="Dismiss warning"
              onDismiss={noop}
            />
          }
          editBanner={{
            label: 'Editing queued message',
            cancelLabel: 'Cancel',
            onCancel: noop,
          }}
          quoteBanner={{
            text: 'Keep attached drawers joined under ComposerBannerSurface so dark seams never band.',
            clearLabel: 'Clear quote',
            onClear: noop,
          }}
          editor={
            <ComposerEditor
              value={text}
              placeholder="Ask anything…"
              isEditing={true}
              mentionPaths={[
                { path: 'packages/ui/src/components/composer/composer-shell.tsx', kind: 'file' },
              ]}
              onChange={setText}
              onSubmit={noop}
            />
          }
          leadingActions={<ComposerAttachButton label="Attach file" onSelectFiles={noop} />}
          primaryActions={{
            isRunning: false,
            canSend: true,
            isEditing: true,
            labels: PRIMARY_LABELS,
            onSubmit: noop,
            onInterrupt: noop,
          }}
        />
        <ComposerShell
          cwd="/Users/demo/batonai"
          dragActive={true}
          editor={
            <ComposerEditor
              value=""
              placeholder="Drop files or folders onto the composer…"
              onChange={noop}
              onSubmit={noop}
            />
          }
          leadingActions={<ComposerAttachButton label="Attach file" onSelectFiles={noop} />}
          primaryActions={{
            isRunning: false,
            canSend: false,
            labels: PRIMARY_LABELS,
            onSubmit: noop,
            onInterrupt: noop,
          }}
        />
      </div>
    );
  },
};

export const ContextChipsAndCitations: Story = {
  render: function ContextChipsStory() {
    return (
      <div className="mx-auto flex max-w-2xl flex-col gap-5">
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card p-4 text-sm">
          <ContextChip kind="mention">
            <File aria-hidden />
            <ContextChipLabel>composer-editor.tsx</ContextChipLabel>
          </ContextChip>
          <ContextChip kind="skill">
            <Sparkles aria-hidden />
            <ContextChipLabel>design-parity</ContextChipLabel>
          </ContextChip>
          <ContextChip kind="terminal">
            <Terminal aria-hidden />
            <ContextChipLabel>pnpm test (lines 12-48)</ContextChipLabel>
            <ContextChipAction aria-label="Remove terminal context" onClick={noop}>
              <X aria-hidden />
            </ContextChipAction>
          </ContextChip>
          <ContextChip kind="image">
            <Image aria-hidden />
            <ContextChipLabel>composer-dark.png</ContextChipLabel>
          </ContextChip>
          <ContextChip kind="citation">
            <Quote aria-hidden />
            <ContextChipLabel>Ensure stacked banners share seams</ContextChipLabel>
          </ContextChip>
          <ContextChip kind="pr-open">
            <GitPullRequestArrow aria-hidden />
            <ContextChipLabel>PR 412</ContextChipLabel>
          </ContextChip>
          <ContextChip kind="pr-merged">
            <GitMerge aria-hidden />
            <ContextChipLabel>PR 389</ContextChipLabel>
          </ContextChip>
          <ContextChip kind="pr-draft">
            <GitPullRequestDraft aria-hidden />
            <ContextChipLabel>PR 418</ContextChipLabel>
          </ContextChip>
          <ContextChip kind="pr-closed">
            <GitPullRequestClosed aria-hidden />
            <ContextChipLabel>PR 304</ContextChipLabel>
          </ContextChip>
          <ContextChip kind="doc-pdf">
            <FileText aria-hidden />
            <ContextChipLabel>spec-v2.pdf</ContextChipLabel>
          </ContextChip>
          <ContextChip state="unresolved">
            <CircleDashed aria-hidden />
            <ContextChipLabel>detached-file.ts</ContextChipLabel>
          </ContextChip>
          <ContextChip state="invalid">
            <TriangleAlert aria-hidden />
            <ContextChipLabel>oversized-bundle.zip</ContextChipLabel>
          </ContextChip>
        </div>

        <ComposerShell
          cwd="/Users/demo/batonai"
          attachments={
            <div className="flex flex-wrap items-center gap-1.5 px-3 pt-2.5">
              <AssistantCitationChip
                citation={{
                  id: 'cite-1',
                  messageId: 'entry-1',
                  text: 'Every attached banner surface should join seamlessly without dark seam banding.',
                  start: 0,
                  end: 79,
                  prefix: '',
                  suffix: '',
                  comment: 'Double check stacked warning + edit banners.',
                }}
                onJumpToSource={noop}
                onRemove={noop}
              />
            </div>
          }
          editor={
            <ComposerEditor
              value="Please verify this requirement against @packages/ui/src/components/composer/composer-banner.tsx"
              placeholder="Ask anything…"
              mentionPaths={[
                { path: 'packages/ui/src/components/composer/composer-banner.tsx', kind: 'file' },
              ]}
              onChange={noop}
              onSubmit={noop}
            />
          }
          leadingActions={<ComposerAttachButton label="Attach file" onSelectFiles={noop} />}
          primaryActions={{
            isRunning: false,
            canSend: true,
            labels: PRIMARY_LABELS,
            onSubmit: noop,
            onInterrupt: noop,
          }}
        />
      </div>
    );
  },
};
