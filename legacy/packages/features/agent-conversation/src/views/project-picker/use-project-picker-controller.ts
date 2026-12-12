import { detectShortcutPlatform, usePersistCallback } from '@batonai/ui';
import { type MouseEvent, type PointerEvent, useEffect, useMemo, useState } from 'react';
import type {
  IAgentConversationService,
  IConversationListModel,
} from '../../agent-conversation/agent-conversation.interface';
import {
  buildProjectPickerItems,
  NO_PROJECT_VALUE,
  resolveProjectPickerShortcut,
} from './project-picker-items';

export function stopProjectRowSelect(
  event: PointerEvent<HTMLButtonElement> | MouseEvent<HTMLButtonElement>,
): void {
  event.preventDefault();
  event.stopPropagation();
}

export interface UseProjectPickerControllerParams {
  readonly open: boolean;
  readonly projects: IConversationListModel['projects'];
  readonly hiddenProjects: IConversationListModel['hiddenProjects'];
  readonly pinnedProjectIds: IConversationListModel['pinnedProjectIds'];
  readonly summaries: IConversationListModel['summaries'];
  readonly currentProjectId?: string;
  readonly currentCwd?: string;
  readonly noProjectLabel: string;
  readonly service: IAgentConversationService;
  readonly onOpenChange: (open: boolean) => void;
  readonly onSelectProject: (directory: string | undefined) => void;
}

export function useProjectPickerController({
  open,
  projects,
  hiddenProjects,
  pinnedProjectIds,
  summaries,
  currentProjectId,
  currentCwd,
  noProjectLabel,
  service,
  onOpenChange,
  onSelectProject,
}: UseProjectPickerControllerParams) {
  const [query, setQuery] = useState('');
  const [addingFolder, setAddingFolder] = useState(false);

  const hiddenProjectIds = useMemo(
    () => new Set(hiddenProjects.map((project) => project.id)),
    [hiddenProjects],
  );
  const { items, boundCount, isFiltered, defaultDirectory } = useMemo(
    () =>
      buildProjectPickerItems({
        projects,
        hiddenProjectIds,
        pinnedProjectIds,
        summaries,
        currentProjectId,
        currentCwd,
        query,
        noProjectLabel,
      }),
    [
      projects,
      hiddenProjectIds,
      pinnedProjectIds,
      summaries,
      currentProjectId,
      currentCwd,
      query,
      noProjectLabel,
    ],
  );

  const handleOpenChange = usePersistCallback((next: boolean) => {
    if (!next) {
      setQuery('');
    }
    onOpenChange(next);
  });

  const confirmDirectory = usePersistCallback((directory: string | undefined) => {
    setQuery('');
    onSelectProject(directory);
    onOpenChange(false);
  });

  const handleSelectNoProject = usePersistCallback(() => confirmDirectory(defaultDirectory));

  const handleAddFolder = usePersistCallback(async () => {
    if (addingFolder) {
      return;
    }
    setAddingFolder(true);
    try {
      const project = await service.chooseProjectFolder();
      if (project) {
        confirmDirectory(project.path);
      }
    } finally {
      setAddingFolder(false);
    }
  });

  const handleTogglePin = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    stopProjectRowSelect(event);
    const id = event.currentTarget.dataset.projectId;
    if (id) {
      service.setProjectPinned(id, event.currentTarget.dataset.pinned !== 'true');
    }
  });

  const handleSelectValue = usePersistCallback((value: string) => {
    if (value === NO_PROJECT_VALUE) {
      handleSelectNoProject();
      return;
    }
    const target = items.find((item) => item.value === value);
    if (target) {
      confirmDirectory(target.isDefault ? defaultDirectory : target.path);
    }
  });

  const handleWindowKeyDown = usePersistCallback((event: KeyboardEvent) => {
    if (!open) {
      return;
    }
    const action = resolveProjectPickerShortcut(event, items, detectShortcutPlatform());
    if (!action) {
      return;
    }
    event.preventDefault();
    if (action.type === 'no-project') {
      handleSelectNoProject();
    } else if (action.type === 'add-folder') {
      void handleAddFolder();
    } else {
      confirmDirectory(action.item.path);
    }
  });

  useEffect(() => {
    if (!open) {
      setQuery('');
      return;
    }
    window.addEventListener('keydown', handleWindowKeyDown);
    return () => window.removeEventListener('keydown', handleWindowKeyDown);
  }, [open]);

  return {
    query,
    setQuery,
    addingFolder,
    items,
    boundCount,
    isFiltered,
    handleOpenChange,
    handleSelectNoProject,
    handleAddFolder,
    handleTogglePin,
    handleSelectValue,
  };
}
