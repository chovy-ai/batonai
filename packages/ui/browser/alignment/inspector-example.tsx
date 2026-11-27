import { i18n, usePersistCallback } from '@batonai/ui';
import { Button, ConversationChangeList, DiffViewer, Tabs } from '@batonai/ui/components';
import { Maximize2, Plus } from '@batonai/ui/icons';
import { useLayoutEffect, useMemo, useState } from 'react';

const files = [
  {
    path: 'conversation-detail-header.tsx',
    name: 'conversation-detail-header.tsx',
    kind: 'update' as const,
    additions: 14,
    deletions: 22,
  },
  {
    path: 'conversation-side-panel.tsx',
    name: 'conversation-side-panel.tsx',
    kind: 'update' as const,
    additions: 19,
    deletions: 11,
  },
];
const patch = [
  '@@ -74,14 +74,8 @@ ConversationDetailHeader',
  '- {summary?.cwd && <PathText value={cwd} />}',
  '- <Button aria-label="Choose folder">...</Button>',
  '+ <ChangesToggle hasUnread={hasDiff} />',
  '+ <ConversationHeaderMenu onFork={...} />',
  ' <Button aria-label="Close session resources">',
  ' <PanelRightClose aria-hidden="true" />',
  ' </Button>',
].join('\n');

/** The same shared list, tabs and compact diff used by the real resource inspector. */
export function AlignmentInspector() {
  const [selected, setSelected] = useState('conversation-detail-header.tsx');
  const [copied, setCopied] = useState(false);
  useLayoutEffect(() => {
    i18n.setLocale('en-US');
  }, []);
  const copy = usePersistCallback(() => {
    void navigator.clipboard.writeText(patch).then(() => setCopied(true));
  });
  const items = useMemo(
    () => [
      {
        value: 'changes',
        label: 'Changes',
        content: (
          <div className="grid gap-2.5 p-2.5">
            <ConversationChangeList
              files={files}
              selectedPath={selected}
              onSelectPath={setSelected}
            />
            <DiffViewer
              patch={patch}
              density="compact"
              footer={
                <div className="flex items-center justify-between [&_button]:px-0 [&_button]:text-micro [&_button:last-child]:font-normal">
                  <Button size="inline" variant="link">
                    Open in editor
                  </Button>
                  <Button size="inline" variant="subtle" onClick={copy}>
                    {copied ? 'Copied' : 'Copy patch'}
                  </Button>
                </div>
              }
            />
          </div>
        ),
      },
      {
        value: 'files',
        label: 'Files',
        content: <p className="p-3 text-caption">Workspace files</p>,
      },
      {
        value: 'preview',
        label: 'Preview',
        content: <p className="p-3 text-caption">File or web preview</p>,
      },
    ],
    [selected, copied],
  );
  return (
    <main className="min-h-screen bg-background p-5">
      <div
        data-alignment="inspector-panel"
        className="flex h-[572px] w-[356px] flex-col bg-sidebar"
      >
        <Tabs
          label="Resource views"
          appearance="underline"
          layout="fill"
          defaultValue="changes"
          items={items}
          toolbarEnd={
            <>
              <Button variant="ghost" size="icon-xs" aria-label="Add resource">
                <Plus className="size-3" />
              </Button>
              <Button variant="ghost" size="icon-xs" aria-label="Expand resources">
                <Maximize2 className="size-3" />
              </Button>
            </>
          }
        />
      </div>
    </main>
  );
}
