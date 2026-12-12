import { type ChangeEvent, memo, useMemo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Check, Folder, FolderPlus } from '../../icons';
import { Button } from '../button/button';
import { Combobox } from '../combobox/combobox';
import { ComboboxEmpty } from '../combobox/combobox-empty';
import { ComboboxItem } from '../combobox/combobox-item';
import { ComboboxList } from '../combobox/combobox-list';
import { ComboboxPopup } from '../combobox/combobox-popup';
import { ComboboxSearchInput } from '../combobox/combobox-search-input';
import { ComboboxTrigger } from '../combobox/combobox-trigger';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import {
  ConversationProjectFilterItem,
  type SidebarProjectOption,
} from './conversation-project-filter-item';
import { ConversationProjectIcon } from './conversation-project-icon';

export interface ConversationProjectFilterLabels {
  readonly filterProjects: string;
  readonly allProjects: string;
  readonly addProject: string;
  readonly searchProjectsPlaceholder?: string;
  readonly noProjectsFound?: string;
  readonly pinProject?: string;
  readonly unpinProject?: string;
  readonly multiSelectHint?: string;
}

export interface ConversationProjectFilterProps {
  readonly projects: readonly SidebarProjectOption[];
  readonly selectedProjectIds: readonly string[];
  readonly labels: ConversationProjectFilterLabels;
  readonly onSelectProject: (projectId: string, multi: boolean) => void;
  readonly onSelectAll: () => void;
  readonly onTogglePinProject?: (projectId: string) => void;
  readonly onAddProject: () => void;
}

export const ConversationProjectFilter = memo(function ConversationProjectFilter({
  projects,
  selectedProjectIds,
  labels,
  onSelectProject,
  onSelectAll,
  onTogglePinProject,
  onAddProject,
}: ConversationProjectFilterProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const selectedSet = useMemo(() => new Set(selectedProjectIds), [selectedProjectIds]);
  const selectedProjects = useMemo(
    () => projects.filter((project) => selectedSet.has(project.id)),
    [projects, selectedSet],
  );

  const filteredProjects = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    const matched = normalized
      ? projects.filter((project) => project.title.toLowerCase().includes(normalized))
      : projects;
    return [...matched].sort((left, right) => {
      if (Boolean(left.pinned) !== Boolean(right.pinned)) {
        return left.pinned ? -1 : 1;
      }
      return 0;
    });
  }, [projects, query]);

  const handleOpenChange = usePersistCallback((nextOpen: boolean) => {
    setOpen(nextOpen);
    if (!nextOpen) {
      setQuery('');
    }
  });

  const handleQueryChange = usePersistCallback((event: ChangeEvent<HTMLInputElement>) => {
    setQuery(event.target.value);
  });

  const handleSelectAll = usePersistCallback(() => {
    onSelectAll();
    setOpen(false);
  });

  const handleSelectProject = usePersistCallback((projectId: string, multi: boolean) => {
    onSelectProject(projectId, multi);
    if (!multi) {
      setOpen(false);
    }
  });

  const handleAddProject = usePersistCallback(() => {
    setOpen(false);
    onAddProject();
  });

  const tooltipLabel = useMemo(() => {
    if (selectedProjects.length === 0) {
      return labels.filterProjects;
    }
    return selectedProjects.map((project) => project.title).join(', ');
  }, [labels.filterProjects, selectedProjects]);

  const triggerButton = useMemo(
    () => (
      <Button
        variant={selectedProjects.length > 0 ? 'secondary' : 'ghost-muted'}
        size="icon-sm"
        aria-label={labels.filterProjects}
        className="relative size-7"
      >
        {selectedProjects.length === 0 ? (
          <Folder className="size-4" />
        ) : selectedProjects.length === 1 ? (
          <ConversationProjectIcon
            iconDataUrl={selectedProjects[0]?.iconDataUrl}
            className="size-4"
          />
        ) : (
          <span className="flex items-center">
            <ConversationProjectIcon
              iconDataUrl={selectedProjects[0]?.iconDataUrl}
              className="size-3.5"
            />
            <ConversationProjectIcon
              iconDataUrl={selectedProjects[1]?.iconDataUrl}
              className="-ml-1.5 size-3.5 rounded-xs bg-sidebar ring-1 ring-sidebar"
            />
          </span>
        )}
      </Button>
    ),
    [labels.filterProjects, selectedProjects],
  );

  return (
    <Combobox open={open} onOpenChange={handleOpenChange} filter={null}>
      <SharedTooltipTrigger label={tooltipLabel} side="bottom">
        <ComboboxTrigger render={triggerButton} />
      </SharedTooltipTrigger>
      <ComboboxPopup align="start" className="w-60">
        <ComboboxSearchInput
          value={query}
          onChange={handleQueryChange}
          placeholder={labels.searchProjectsPlaceholder ?? labels.filterProjects}
        />
        <ComboboxList scrollAreaClassName="max-h-64">
          <ComboboxItem
            value="__all__"
            selectedFill={false}
            data-selected={selectedProjectIds.length === 0 || undefined}
            onClick={handleSelectAll}
          >
            <Folder className="size-3.5 shrink-0 text-muted-foreground" />
            <span className="min-w-0 flex-1 truncate">{labels.allProjects}</span>
            {selectedProjectIds.length === 0 ? (
              <Check className="size-3.5 shrink-0 text-primary" aria-hidden />
            ) : null}
          </ComboboxItem>
          {filteredProjects.map((project) => (
            <ConversationProjectFilterItem
              key={project.id}
              project={project}
              selected={selectedSet.has(project.id)}
              pinLabel={labels.pinProject ?? labels.filterProjects}
              unpinLabel={labels.unpinProject ?? labels.filterProjects}
              onSelect={handleSelectProject}
              onTogglePin={onTogglePinProject}
            />
          ))}
          {filteredProjects.length === 0 && query.trim() ? (
            <ComboboxEmpty>{labels.noProjectsFound ?? labels.filterProjects}</ComboboxEmpty>
          ) : null}
        </ComboboxList>
        <div className="border-t border-border/70 p-1">
          <button
            type="button"
            onClick={handleAddProject}
            className="flex h-7 w-full cursor-pointer items-center gap-2 rounded-sm px-2 text-left text-xs font-medium text-muted-foreground transition-colors hover:bg-foreground/[0.08] hover:text-foreground"
          >
            <FolderPlus className="size-3.5 shrink-0" aria-hidden />
            <span className="truncate">{labels.addProject}</span>
          </button>
          {labels.multiSelectHint ? (
            <div className="px-2 pt-1 text-2xs text-muted-foreground/75">
              {labels.multiSelectHint}
            </div>
          ) : null}
        </div>
      </ComboboxPopup>
    </Combobox>
  );
});
