import { useService } from '@batonai/bedrock/di/react';
import { type ShortcutKey, useTranslator } from '@batonai/ui';
import { CommandDialog } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useMemo } from 'react';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import { conversationMessages } from '../i18n';
import { ProjectPickerEmpty } from './project-picker-empty';
import { buildProjectPickerOptions, renderProjectPickerListFooter } from './project-picker-options';
import { stopProjectRowSelect, useProjectPickerController } from './use-project-picker-controller';

const noProjectShortcut: readonly ShortcutKey[] = ['Alt', 'Mod', 'N'];
const addFolderShortcut: readonly ShortcutKey[] = ['Mod', 'O'];

export interface ConversationProjectPickerDialogProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly onCloseAutoFocus?: (event: Event) => void;
  /** Called when the user selects a project directory (or default unassigned directory). */
  readonly onSelectProject: (directory: string | undefined) => void;
  /** Optional back handler when drilled in from the global ⌘K command palette. */
  readonly onBack?: () => void;
  /** Active conversation/filter project ID used to highlight and place the current project first. */
  readonly currentProjectId?: string;
  /** Active conversation/draft working directory used as fallback to identify the current project. */
  readonly currentCwd?: string;
}

export const ConversationProjectPickerDialog = observer(function ConversationProjectPickerDialog({
  open,
  onOpenChange,
  onCloseAutoFocus,
  onSelectProject,
  onBack,
  currentProjectId,
  currentCwd,
}: ConversationProjectPickerDialogProps) {
  const t = useTranslator(conversationMessages);
  const service = useService(IAgentConversationService);
  const { projects, hiddenProjects, pinnedProjectIds, summaries, status } = service.list;
  const loading = status === 'loading' && projects.length === 0;
  const noProjectLabel = t('projectPickerNoProject');

  const {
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
  } = useProjectPickerController({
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
  });

  const groupHeading = isFiltered
    ? t('projectPickerMatchingGroup', { count: items.length })
    : t('projectPickerGroup');
  const options = useMemo(
    () =>
      buildProjectPickerOptions({
        items,
        groupHeading,
        currentLabel: t('projectPickerCurrent'),
        localLabel: t('projectPickerLocal'),
        noProjectShortcut,
        pinLabelFor: (item) =>
          item.pinned
            ? t('projectPickerUnpin', { name: item.title })
            : t('projectPickerPin', { name: item.title }),
        onPinPointerDown: stopProjectRowSelect,
        onPinClick: handleTogglePin,
      }),
    [items, groupHeading, t, handleTogglePin],
  );

  const trimmedQuery = query.trim();
  const footerMeta = isFiltered
    ? t('projectPickerFiltered')
    : onBack
      ? undefined
      : boundCount === 1
        ? t('projectPickerBoundCountOne')
        : boundCount > 1
          ? t('projectPickerBoundCount', { count: boundCount })
          : undefined;

  return (
    <CommandDialog
      appearance="project"
      open={open}
      onOpenChange={handleOpenChange}
      onCloseAutoFocus={onCloseAutoFocus}
      title={t('projectPickerTitle')}
      placeholder={onBack ? t('projectPickerBackPlaceholder') : t('projectPickerPlaceholder')}
      options={options}
      onSelect={handleSelectValue}
      searchValue={query}
      onSearchChange={setQuery}
      shouldFilter={false}
      loading={loading}
      onBack={onBack}
      listFooter={
        items.length > 0 || loading
          ? renderProjectPickerListFooter({
              label: t('projectPickerAddFolder'),
              shortcut: addFolderShortcut,
              disabled: addingFolder,
              onClick: handleAddFolder,
            })
          : undefined
      }
      emptyContent={
        <ProjectPickerEmpty
          title={
            trimmedQuery
              ? t('projectPickerEmptyQuery', { query: trimmedQuery })
              : t('projectPickerEmptyTitle')
          }
          hint={t('projectPickerEmptyHint')}
          addFolderLabel={t('projectPickerAddFolder')}
          addFolderShortcut={addFolderShortcut}
          noProjectLabel={noProjectLabel}
          noProjectShortcut={noProjectShortcut}
          addingFolder={addingFolder}
          onAddFolder={handleAddFolder}
          onSelectNoProject={handleSelectNoProject}
        />
      }
      shortcutVariant="plain"
      iconAlign="start"
      footerSurface="subtle"
      shortcut={false}
      closeOnSelect={false}
      footer={
        footerMeta ? (
          <span className="shrink-0 text-micro text-dim-foreground tabular-nums">{footerMeta}</span>
        ) : undefined
      }
    />
  );
});
