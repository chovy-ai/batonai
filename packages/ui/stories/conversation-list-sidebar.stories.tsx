import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import {
  Button,
  ConversationArchivedSection,
  ConversationListItem,
  ConversationSidebarHeader,
  ConversationSidebarSearch,
  DropdownMenu,
  EmptyState,
} from '../src/components';
import { Ellipsis } from '../src/icons';
import { useConversationListNavigation } from '../src/index';

const examples = [
  { title: 'Conversation layout', summary: 'first fixture turn complete', unread: true },
  { title: 'Tool activity', summary: 'Inspect the list while another conversation streams.' },
  { title: 'Summarize this workspace.', summary: 'Draft', draft: true },
] as const;

function SidebarExample() {
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<string>(examples[0].title);
  const [working, setWorking] = useState(true);
  const onKeyDown = useConversationListNavigation(setQuery);
  const rows = examples.filter(({ title, summary }) =>
    [title, summary].some((text) => text.toLowerCase().includes(query.trim().toLowerCase())),
  );
  return (
    <aside
      aria-label="Conversation list"
      onKeyDown={onKeyDown}
      className="mx-auto flex w-full max-w-69 flex-col rounded-lg bg-background ring-shadow"
    >
      <ConversationSidebarHeader title="Conversations" />
      <ConversationSidebarSearch
        value={query}
        onValueChange={setQuery}
        onCreate={() => setSelected('')}
      />
      <div className="grid gap-0.5 p-2">
        {rows.map((row) => (
          <ConversationListItem
            key={row.title}
            {...row}
            projectName="Conversation UI"
            timestamp="2m"
            selected={selected === row.title}
            onSelect={() => setSelected(row.title)}
            actions={
              <DropdownMenu
                trigger={
                  <Button size="icon-xs" variant="ghost" aria-label={`Actions for ${row.title}`}>
                    <Ellipsis aria-hidden="true" />
                  </Button>
                }
                items={[
                  { id: 'rename', label: 'Rename', onSelect: () => setSelected(row.title) },
                  { id: 'archive', label: 'Archive', onSelect: () => setSelected('') },
                ]}
              />
            }
          />
        ))}
        {!rows.length && <EmptyState title="No matching conversations" />}
      </div>
      {!query && (
        <ConversationArchivedSection
          label="In progress"
          open={working}
          onOpenChange={setWorking}
          count={1}
        >
          <ConversationListItem
            title="Pending approval"
            projectName="Conversation UI"
            statusBadge={<span className="text-warning-foreground">Needs input</span>}
            onSelect={() => setSelected('Pending approval')}
            selected={selected === 'Pending approval'}
          />
        </ConversationArchivedSection>
      )}
    </aside>
  );
}

export default { title: 'Conversation/List sidebar', component: SidebarExample } satisfies Meta<
  typeof SidebarExample
>;
export const Default: StoryObj<typeof SidebarExample> = {};
