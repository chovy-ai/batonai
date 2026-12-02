import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import {
  Button,
  ContextMenu,
  ConversationArchivedSection,
  ConversationListItem,
  ConversationListSelection,
  ConversationSidebarHeader,
  ConversationSidebarSearch,
  DropdownMenu,
  EmptyState,
} from '../src/components';
import { Ellipsis } from '../src/icons';
import { useConversationListSelection } from '../src/index';

const examples = [
  { title: 'Conversation layout', summary: 'first fixture turn complete', unread: true },
  { title: 'Tool activity', summary: 'Inspect the list while another conversation streams.' },
  { title: 'Summarize this workspace.', summary: 'Draft', draft: true },
] as const;

function SidebarExample() {
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<string>(examples[0].title);
  const [working, setWorking] = useState(true);
  const selection = useConversationListSelection(setQuery);
  const rows = examples.filter(({ title, summary }) =>
    [title, summary].some((text) => text.toLowerCase().includes(query.trim().toLowerCase())),
  );
  return (
    <aside
      aria-label="Conversation list"
      ref={selection.ref}
      onKeyDown={selection.onKeyDown}
      onClickCapture={selection.onClickCapture}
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
            conversationKey={'draft' in row ? undefined : row.title}
            multiSelected={selection.selected.has(row.title)}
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
          <ContextMenu
            items={
              selection.selected.has('Pending approval')
                ? [
                    {
                      id: 'archive-selection',
                      label: 'Archive selected',
                      onSelect: selection.clear,
                    },
                  ]
                : [{ id: 'rename', label: 'Rename', onSelect: () => {} }]
            }
            restoreFocusSelector='[data-slot="conversation-list-open"]'
          >
            <div>
              <ConversationListItem
                title="Pending approval"
                conversationKey="Pending approval"
                multiSelected={selection.selected.has('Pending approval')}
                projectName="Conversation UI"
                statusBadge={<span className="text-warning-foreground">Needs input</span>}
                onSelect={() => setSelected('Pending approval')}
                selected={selected === 'Pending approval'}
              />
            </div>
          </ContextMenu>
        </ConversationArchivedSection>
      )}
      <ConversationListSelection
        count={selection.selected.size}
        active
        archived={false}
        onClear={selection.clear}
        onChangeArchive={selection.clear}
      />
    </aside>
  );
}

export default { title: 'Conversation/List sidebar', component: SidebarExample } satisfies Meta<
  typeof SidebarExample
>;
export const Default: StoryObj<typeof SidebarExample> = {};
export const SelectedAcrossSections: StoryObj<typeof SidebarExample> = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const current = canvas.getByRole('button', { name: /Tool activity.*Inspect the list/ });
    const pending = canvas.getByRole('button', {
      name: /Pending approval.*Needs input|Needs input.*Pending approval/,
    });
    await userEvent.click(current);
    await userEvent.keyboard('{Shift>}{ArrowDown}{/Shift}');
    await expect(current).toHaveAttribute('aria-current', 'page');
    await expect(pending).toHaveAttribute('aria-pressed', 'true');
    await waitFor(() =>
      expect(canvas.getByRole('region', { name: /批量操作|Bulk actions/ })).toBeVisible(),
    );
    await userEvent.keyboard('{Shift>}{F10}{/Shift}');
    const overlays = within(canvasElement.ownerDocument.body);
    await waitFor(() =>
      expect(overlays.getByRole('menuitem', { name: 'Archive selected' })).toBeVisible(),
    );
    await userEvent.keyboard('{Escape}');
    await waitFor(() => {
      expect(overlays.queryByRole('menu')).not.toBeInTheDocument();
      expect(canvas.getByRole('textbox', { name: /搜索对话|Search conversations/ })).toBeVisible();
    });
    await expect(pending).toHaveAttribute('aria-pressed', 'true');
  },
};
