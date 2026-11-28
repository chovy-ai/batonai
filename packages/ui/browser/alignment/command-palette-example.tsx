import { i18n } from '@batonai/ui';
import { Button, CommandDialog, type CommandOption } from '@batonai/ui/components';
import { MessageSquare, PanelLeft, Plus } from '@batonai/ui/icons';
import { useLayoutEffect } from 'react';

const noop = () => undefined;

const paletteOptions: readonly CommandOption[] = [
  {
    value: 'conversation:1',
    label: 'Align 3-pane header & resource panel',
    meta: 'chovy-ai/batonai',
    icon: <MessageSquare />,
    group: 'Recent conversations',
  },
  {
    value: 'conversation:2',
    label: 'Refactor composer state panels',
    meta: 'chovy-ai/batonai',
    icon: <MessageSquare />,
    group: 'Recent conversations',
  },
  {
    value: 'action:new-conversation',
    label: 'New conversation',
    icon: <Plus />,
    shortcut: ['Mod', 'N'],
    group: 'Quick actions',
  },
  {
    value: 'action:toggle-sidebar',
    label: 'Toggle conversation sidebar',
    icon: <PanelLeft />,
    shortcut: ['Mod', 'B'],
    group: 'Quick actions',
  },
];

export function AlignmentCommandPalette() {
  useLayoutEffect(() => {
    i18n.setLocale('en-US');
  }, []);

  return (
    <main data-alignment="command-palette" className="min-h-screen bg-background">
      <CommandDialog
        open
        shortcut={false}
        density="compact"
        shortcutVariant="palette"
        options={paletteOptions}
        onSelect={noop}
        placeholder="Search conversations, projects, skills, or commands…"
        footer={
          <Button size="inline" variant="link" onClick={noop}>
            Load more results
          </Button>
        }
      />
    </main>
  );
}
