import { type ChangeEvent, type KeyboardEvent, memo, useMemo, useRef, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Combobox } from '../combobox/combobox';
import { ComboboxList } from '../combobox/combobox-list';
import { ComboboxPopup } from '../combobox/combobox-popup';
import { ComboboxSearchInput } from '../combobox/combobox-search-input';
import { ComboboxTrigger } from '../combobox/combobox-trigger';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import { SidebarMenuButton } from '../sidebar/sidebar-menu-button';
import {
  ConversationProjectFilterItem,
  renderProjectFilterActionRows,
  renderProjectTriggerIcon,
} from './conversation-project-filter-item';
import {
  ADD_PROJECT_ITEM_VALUE,
  ALL_PROJECTS_ITEM_VALUE,
  type ConversationProjectFilterProps,
  hasShiftKey,
  isProjectOptionKey,
  orderProjectsWhileOpen,
  POPUP_COLLISION_AVOIDANCE,
  sortProjectsPinnedFirst,
} from './conversation-project-filter-logic';

export type {
  ConversationProjectFilterLabels,
  ConversationProjectFilterProps,
} from './conversation-project-filter-logic';

export const ConversationProjectFilter = memo(function ConversationProjectFilter({
  projects,
  selectedProjectIds,
  labels,
  defaultOpen = false,
  onSelectProject,
  onSelectAll,
  onTogglePinProject,
  onAddProject,
}: ConversationProjectFilterProps) {
  const [open, setOpen] = useState(defaultOpen);
  const [query, setQuery] = useState('');
  const [openOrderIds, setOpenOrderIds] = useState<readonly string[] | null>(() =>
    defaultOpen ? sortProjectsPinnedFirst(projects).map((project) => project.id) : null,
  );
  const highlightedKeyRef = useRef<string | undefined>(undefined);
  const selectedSet = useMemo(() => new Set(selectedProjectIds), [selectedProjectIds]);
  const selectedProjects = useMemo(
    () => projects.filter((project) => selectedSet.has(project.id)),
    [projects, selectedSet],
  );
  const orderedProjects = useMemo(
    () => orderProjectsWhileOpen(projects, open, openOrderIds),
    [open, openOrderIds, projects],
  );
  const normalizedQuery = query.trim().toLowerCase();
  const filteredProjects = useMemo(
    () =>
      normalizedQuery
        ? orderedProjects.filter((project) => project.title.toLowerCase().includes(normalizedQuery))
        : orderedProjects,
    [normalizedQuery, orderedProjects],
  );

  const handleOpenChange = usePersistCallback(
    (nextOpen: boolean, details?: { reason?: string; event?: Event }) => {
      if (!nextOpen && details?.reason === 'item-press' && hasShiftKey(details.event)) {
        return;
      }
      setOpen(nextOpen);
      if (nextOpen) {
        setOpenOrderIds(sortProjectsPinnedFirst(projects).map((project) => project.id));
      } else {
        setQuery('');
        setOpenOrderIds(null);
        highlightedKeyRef.current = undefined;
      }
    },
  );
  const handleQueryChange = usePersistCallback((event: ChangeEvent<HTMLInputElement>) =>
    setQuery(event.target.value),
  );
  const handleItemHighlighted = usePersistCallback((value: string | undefined) => {
    highlightedKeyRef.current = value;
  });
  const handleSearchKeyDown = usePersistCallback((event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing || event.key === 'Process' || event.keyCode === 229) {
      return;
    }
    const key = highlightedKeyRef.current;
    if (event.shiftKey && event.key === 'Enter' && isProjectOptionKey(key)) {
      event.preventDefault();
      onSelectProject(key, true);
    }
  });
  const handleValueChange = usePersistCallback((rawValue: unknown, details?: { event?: Event }) => {
    const value = typeof rawValue === 'string' ? rawValue : null;
    if (!value) {
      return;
    }
    if (value === ADD_PROJECT_ITEM_VALUE) {
      setOpen(false);
      setQuery('');
      onAddProject();
      return;
    }
    if (value === ALL_PROJECTS_ITEM_VALUE) {
      onSelectAll();
      setOpen(false);
      return;
    }
    const multi = hasShiftKey(details?.event);
    onSelectProject(value, multi);
    if (!multi) {
      setOpen(false);
    }
  });

  const tooltipLabel =
    selectedProjects.length === 0
      ? labels.filterProjects
      : `${labels.filterProjects}: ${selectedProjects.map((project) => project.title).join(', ')}`;
  const triggerButton = useMemo(
    () => (
      <SidebarMenuButton size="icon" aria-label={tooltipLabel} className="relative size-7 shrink-0">
        {renderProjectTriggerIcon(selectedProjects)}
      </SidebarMenuButton>
    ),
    [selectedProjects, tooltipLabel],
  );
  const pinLabel = labels.pinProject ?? labels.filterProjects;
  const unpinLabel = labels.unpinProject ?? labels.filterProjects;
  const isFiltering = normalizedQuery.length > 0;

  return (
    <Combobox
      open={open}
      onOpenChange={handleOpenChange}
      onItemHighlighted={handleItemHighlighted}
      value={null}
      onValueChange={handleValueChange}
      autoHighlight
      filter={null}
    >
      <SharedTooltipTrigger label={tooltipLabel} side="bottom">
        <ComboboxTrigger render={triggerButton} />
      </SharedTooltipTrigger>
      <ComboboxPopup
        align="start"
        aria-label={labels.filterProjects}
        collisionAvoidance={POPUP_COLLISION_AVOIDANCE}
        className="w-72 max-w-(--available-width) overflow-hidden"
      >
        <ComboboxSearchInput
          value={query}
          onChange={handleQueryChange}
          onKeyDown={handleSearchKeyDown}
          placeholder={labels.searchProjectsPlaceholder ?? labels.filterProjects}
        />
        <ComboboxList scrollAreaClassName="max-h-72" aria-multiselectable="true">
          {!isFiltering
            ? renderProjectFilterActionRows(
                ADD_PROJECT_ITEM_VALUE,
                ALL_PROJECTS_ITEM_VALUE,
                labels.addProject,
                labels.allProjects,
                selectedProjectIds.length === 0,
              )
            : null}
          {filteredProjects.map((project) => (
            <ConversationProjectFilterItem
              key={project.id}
              project={project}
              selected={selectedSet.has(project.id)}
              pinLabel={pinLabel}
              unpinLabel={unpinLabel}
              onTogglePin={onTogglePinProject}
            />
          ))}
          {filteredProjects.length === 0 && isFiltering ? (
            <div className="p-2 text-center text-sm text-muted-foreground" role="status">
              {labels.noProjectsFound ?? labels.filterProjects}
            </div>
          ) : null}
        </ComboboxList>
      </ComboboxPopup>
    </Combobox>
  );
});
