import { CommandDialog, ProjectIcon } from '@batonai/ui/components';
import { useMemo, useState } from 'react';
import { ProjectPickerEmpty } from '../../../packages/features/agent-conversation/src/views/project-picker/project-picker-empty';
import { buildProjectPickerItems } from '../../../packages/features/agent-conversation/src/views/project-picker/project-picker-items';
import {
  buildProjectPickerOptions,
  renderProjectPickerListFooter,
} from '../../../packages/features/agent-conversation/src/views/project-picker/project-picker-options';

const noop = () => undefined;
const projects = [
  { id: 'batonai', title: 'chovy-ai/batonai', path: '/Users/zhengweibin/Desktop/new-multica' },
  { id: 'chovy-multica', title: 'chovy-multica', path: '/Users/zhengweibin/Desktop/chovy-multica' },
  { id: 'multica', title: 'multica', path: '/Users/zhengweibin/Desktop/share-workspace/multica' },
  { id: 'baton-docs', title: 'baton-docs', path: '/Users/zhengweibin/Desktop/baton-docs' },
];
export function PickerScene({ variant }: { variant: string }) {
  const [query, setQuery] = useState(
    variant === 'search' ? 'multica' : variant === 'empty' ? 'missing' : '',
  );
  const [pinned, setPinned] = useState(['batonai', 'chovy-multica']);
  const input = useMemo(
    () =>
      buildProjectPickerItems({
        projects:
          variant === 'search'
            ? projects.slice(1, 3)
            : variant === 'drill'
              ? projects.slice(0, 3)
              : projects,
        hiddenProjectIds: new Set(),
        pinnedProjectIds: pinned,
        summaries: new Map(),
        currentProjectId: 'batonai',
        query,
        noProjectLabel: 'No project',
      }),
    [query, pinned, variant],
  );
  const options = useMemo(
    () =>
      buildProjectPickerOptions({
        items: input.items
          .toSorted(
            (a, b) =>
              ['batonai', 'unassigned', 'chovy-multica', 'multica', 'baton-docs'].indexOf(a.id) -
              ['batonai', 'unassigned', 'chovy-multica', 'multica', 'baton-docs'].indexOf(b.id),
          )
          .map((item, index) => ({
            ...item,
            monogram: { batonai: 'BA', multica: 'MA' }[item.id] ?? item.monogram,
            shortcutNumber: item.isDefault
              ? undefined
              : index + (variant === 'search' || index === 0 ? 1 : 0),
          })),
        groupHeading: query ? `Matching projects (${input.items.length})` : 'Projects',
        currentLabel: 'Current',
        localLabel: 'Local',
        noProjectShortcut: ['Alt', 'Mod', 'N'],
        pinLabelFor: (item) => `Pin ${item.title}`,
        onPinPointerDown: (event) => event.stopPropagation(),
        onPinClick: (event) => {
          event.stopPropagation();
          const id = event.currentTarget.dataset.projectId;
          if (id) {
            setPinned((prev) => (prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id]));
          }
        },
      }).map((option) => ({
        ...option,
        icon: (
          <ProjectIcon
            size="picker"
            isDefault={option.value === 'project:unassigned'}
            monogram={
              {
                'project:batonai': 'BA',
                'project:chovy-multica': 'CM',
                'project:multica': 'MA',
                'project:baton-docs': 'BD',
              }[option.value]
            }
            colorKey={
              {
                'project:batonai': 'project-1',
                'project:chovy-multica': 'project-0',
                'project:multica': 'project-7',
                'project:baton-docs': 'project-6',
              }[option.value]
            }
          />
        ),
      })),
    [input, query, variant],
  );
  return (
    <CommandDialog
      appearance="project"
      open
      shortcut={false}
      title="New conversation"
      options={options}
      onSelect={noop}
      onBack={variant === 'drill' ? noop : undefined}
      placeholder={variant === 'drill' ? 'Search…' : 'Search projects or paths…'}
      searchValue={query}
      onSearchChange={setQuery}
      shouldFilter={false}
      shortcutVariant="plain"
      iconAlign="start"
      footerSurface="subtle"
      closeOnSelect={false}
      listFooter={
        options.length
          ? renderProjectPickerListFooter({
              label: 'Add project folder…',
              shortcut: ['Mod', 'O'],
              disabled: false,
              onClick: noop,
            })
          : undefined
      }
      footer={
        variant === 'drill' ? undefined : <span>{query ? 'Filtered' : '4 bound projects'}</span>
      }
      emptyContent={
        <ProjectPickerEmpty
          title={`No projects match “${query}”`}
          hint="Add a project folder or continue without a project."
          addFolderLabel="Add project folder…"
          addFolderShortcut={['Mod', 'O']}
          noProjectLabel="No project"
          noProjectShortcut={['Alt', 'Mod', 'N']}
          addingFolder={false}
          onAddFolder={noop}
          onSelectNoProject={noop}
        />
      }
    />
  );
}
