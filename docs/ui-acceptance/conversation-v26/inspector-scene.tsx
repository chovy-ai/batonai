import {
  Button,
  ConversationChangeList,
  ConversationMarkdown,
  ConversationMessage,
  ConversationSideStream,
  DiffViewer,
  Tabs,
} from '@batonai/ui/components';
import { Maximize2, Plus } from '@batonai/ui/icons';
import { FileChangeFooter } from '../../../packages/features/agent-conversation/src/views/side/conversation-file-change-footer';
import { inspectorFiles, inspectorPatch } from './inspector-fixtures';
import { noop } from './stream-fixtures';

export function InspectorScene({ variant }: { variant: string }) {
  return (
    <main
      data-slot="inspector-scene"
      style={{
        width: variant === 'side' ? 650 : 380,
        margin: 40,
        background: 'var(--baton-surface-sidebar)',
      }}
    >
      {variant === 'side' ? (
        <ConversationSideStream
          label="Side conversation"
          title="Side · Discuss ring-shadow fallback"
          meta="Side tab"
          backLabel="Back to side list"
          onBack={noop}
          quote={'"Reply code blocks use subtle surface contrast so answers stay scannable"'}
        >
          <div className="grid gap-2 px-3.5 pb-3.5 [&_[data-slot=conversation-message][data-variant=bubble]>div]:rounded-[8.5px] [&_[data-slot=conversation-message][data-variant=bubble]>div]:py-1.5 [&_[data-slot=conversation-message][data-variant=bubble]>div]:text-[13.5px]">
            <ConversationMessage label="User prompt" variant="bubble">
              Should dark mode match #0e1117?
            </ConversationMessage>
            <ConversationMarkdown
              className="text-body leading-5 [&_p]:leading-5 text-subtle-foreground"
              text="Yes — matches --baton-surface-code in tokens.css."
            />
          </div>
        </ConversationSideStream>
      ) : (
        <Tabs
          label="Resource view"
          appearance="resource"
          layout="fill"
          defaultValue="changes"
          toolbarEnd={
            <div className="-me-3 flex shrink-0 items-center pe-1 text-muted-foreground [&_button]:size-7 [&_button]:text-muted-foreground [&_svg]:size-3.75">
              <Button aria-label="Add content" size="icon-xs" variant="ghost">
                <Plus />
              </Button>
              <Button aria-label="Expand panel" size="icon-xs" variant="ghost">
                <Maximize2 />
              </Button>
            </div>
          }
          items={[
            {
              value: 'changes',
              label: 'Changes',
              content: (
                <div className="grid gap-3">
                  <ConversationChangeList
                    files={inspectorFiles}
                    selectedPath="header"
                    onSelectPath={noop}
                  />
                  <div className="px-3">
                    <DiffViewer
                      patch={inspectorPatch}
                      density="compact"
                      footer={
                        <FileChangeFooter
                          hasEditorAction
                          hasPatch
                          copied={false}
                          embedded
                          onOpenInEditor={noop}
                          onCopyPatch={noop}
                        />
                      }
                    />
                  </div>
                </div>
              ),
            },
            { value: 'files', label: 'Files', content: null },
            { value: 'preview', label: 'Preview', content: null },
          ]}
        />
      )}
    </main>
  );
}
