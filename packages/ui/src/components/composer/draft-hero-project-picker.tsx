import { type ChangeEvent, type KeyboardEvent, memo, useMemo, useRef, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { formatShortcut } from '../../lib/shortcut';
import { InlineButton } from '../button/inline-button';
import { Combobox } from '../combobox/combobox';
import { ComboboxEmpty } from '../combobox/combobox-empty';
import { ComboboxList } from '../combobox/combobox-list';
import { ComboboxPopup } from '../combobox/combobox-popup';
import { ComboboxSearchInput } from '../combobox/combobox-search-input';
import { ComboboxTrigger } from '../combobox/combobox-trigger';
import { useComboboxFilter } from '../combobox/use-combobox-filter';
import { Tooltip } from '../tooltip/tooltip';
import { TooltipPopup } from '../tooltip/tooltip-popup';
import { TooltipScrollDismissArea } from '../tooltip/tooltip-scroll-dismiss-area';
import { TooltipTrigger } from '../tooltip/tooltip-trigger';
import type { DraftHeroHeadlineLabels, DraftHeroProjectOption } from './draft-hero-headline';
import { DraftHeroPickerItem, type DraftHeroPickerRowItem } from './draft-hero-picker-item';
import { DraftHeroProjectName } from './draft-hero-project-name';

const ADD_PROJECT_VALUE = '__add-project__';
const itemToStringLabel = (item: DraftHeroPickerRowItem) => item.label;
const isItemEqualToValue = (a: DraftHeroPickerRowItem, b: DraftHeroPickerRowItem) =>
  a.value === b.value;

export interface DraftHeroProjectPickerProps {
  readonly activeProject?: DraftHeroProjectOption;
  readonly projects: readonly DraftHeroProjectOption[];
  readonly labels: DraftHeroHeadlineLabels;
  readonly pinShortcutLabel?: string;
  readonly onSelectProject: (project: DraftHeroProjectOption) => void;
  readonly onAddProject: () => void;
  readonly onTogglePinProject?: (projectId: string) => void;
}

export const DraftHeroProjectPicker = memo(function DraftHeroProjectPicker(
  props: DraftHeroProjectPickerProps,
) {
  const { activeProject, projects, labels, onSelectProject, onAddProject, onTogglePinProject } =
    props;
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const highlightedRef = useRef<string | null>(null);
  const lockedOrderRef = useRef<readonly string[] | null>(null);
  const filter = useComboboxFilter();

  const sorted = useMemo(
    () => [...projects.filter((item) => item.pinned), ...projects.filter((item) => !item.pinned)],
    [projects],
  );
  const projectById = useMemo(
    () => new Map(sorted.map((item) => [item.id, item] as const)),
    [sorted],
  );
  const pickerItems: readonly DraftHeroPickerRowItem[] = useMemo(() => {
    const raw: DraftHeroPickerRowItem[] = [
      ...sorted.map((item) => ({ value: item.id, label: item.title })),
      { value: ADD_PROJECT_VALUE, label: labels.addProject },
    ];
    if (!open) {
      lockedOrderRef.current = null;
      return raw;
    }
    if (lockedOrderRef.current === null) {
      lockedOrderRef.current = raw.map((item) => item.value);
      return raw;
    }
    const order = new Map(lockedOrderRef.current.map((key, index) => [key, index] as const));
    return [...raw].sort(
      (a, b) =>
        (order.get(a.value) ?? Number.MAX_SAFE_INTEGER) -
        (order.get(b.value) ?? Number.MAX_SAFE_INTEGER),
    );
  }, [labels.addProject, open, sorted]);

  const trimmedQuery = query.trim().normalize('NFC');
  const filteredItems = useMemo(
    () =>
      trimmedQuery.length === 0
        ? pickerItems
        : pickerItems.filter(
            (item) =>
              item.value !== ADD_PROJECT_VALUE &&
              filter.contains(item.label.normalize('NFC'), trimmedQuery),
          ),
    [filter, pickerItems, trimmedQuery],
  );
  const selectedItem = pickerItems.find((item) => item.value === activeProject?.id) ?? null;

  const handleOpenChange = usePersistCallback((nextOpen: boolean) => {
    setOpen(nextOpen);
    setQuery('');
    if (!nextOpen) {
      highlightedRef.current = null;
    }
  });
  const handleValueChange = usePersistCallback((item: DraftHeroPickerRowItem | null) => {
    if (!item) {
      return;
    }
    setOpen(false);
    setQuery('');
    if (item.value === ADD_PROJECT_VALUE) {
      onAddProject();
      return;
    }
    const found = projectById.get(item.value);
    if (found && found.id !== activeProject?.id) {
      onSelectProject(found);
    }
  });
  const handleSearchChange = usePersistCallback((event: ChangeEvent<HTMLInputElement>) => {
    setQuery(event.target.value);
  });
  const handleSearchKeyDown = usePersistCallback((event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing || event.keyCode === 229) {
      return;
    }
    const highlighted = highlightedRef.current;
    const isPin =
      (event.metaKey || event.ctrlKey) && event.shiftKey && event.key.toLowerCase() === 'p';
    if (!onTogglePinProject || !isPin || !highlighted || highlighted === ADD_PROJECT_VALUE) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    onTogglePinProject(highlighted);
  });
  const handleHighlight = usePersistCallback((item: DraftHeroPickerRowItem | undefined) => {
    highlightedRef.current = item?.value ?? null;
  });

  const pinShortcut = props.pinShortcutLabel ?? formatShortcut(['Mod', 'Shift', 'p']);
  const displayName = activeProject?.title.trim() || labels.chooseProject;
  const renderItem = useMemo(
    () => (item: DraftHeroPickerRowItem) => (
      <DraftHeroPickerItem
        key={item.value}
        item={item}
        project={projectById.get(item.value)}
        labels={labels}
        pinShortcut={pinShortcut}
        onTogglePinProject={onTogglePinProject}
      />
    ),
    [labels, onTogglePinProject, pinShortcut, projectById],
  );

  return (
    <Combobox
      items={pickerItems}
      filteredItems={filteredItems}
      autoHighlight
      itemToStringLabel={itemToStringLabel}
      isItemEqualToValue={isItemEqualToValue}
      open={open}
      onItemHighlighted={handleHighlight}
      onOpenChange={handleOpenChange}
      value={selectedItem}
      onValueChange={handleValueChange}
    >
      <Tooltip>
        <TooltipTrigger
          render={
            <ComboboxTrigger
              aria-label={displayName}
              render={<InlineButton tone="picker" />}
              data-draft-project-trigger=""
              className="pointer-events-auto min-w-0 max-w-full align-baseline"
            />
          }
        >
          <DraftHeroProjectName value={displayName} singleLine />
        </TooltipTrigger>
        {activeProject?.title ? (
          <TooltipPopup side="top">{activeProject.title}</TooltipPopup>
        ) : null}
      </Tooltip>
      <ComboboxPopup
        align="center"
        className="w-72 overflow-hidden"
        render={<TooltipScrollDismissArea holdPositionOnExit />}
      >
        <ComboboxSearchInput
          aria-label={labels.searchProjects}
          placeholder={labels.searchProjects}
          value={query}
          onChange={handleSearchChange}
          onKeyDown={handleSearchKeyDown}
        />
        <ComboboxEmpty>{labels.noProjects}</ComboboxEmpty>
        <ComboboxList>{renderItem}</ComboboxList>
      </ComboboxPopup>
    </Combobox>
  );
});
