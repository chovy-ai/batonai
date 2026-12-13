import { type MouseEvent, memo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Bookmark, Check, ChevronDown, Plus } from '../../icons';
import { Button } from '../button/button';
import { Menu } from '../menu/menu';
import { MenuItem } from '../menu/menu-item';
import { MenuItemLabel } from '../menu/menu-item-label';
import { MenuPopup } from '../menu/menu-popup';
import { MenuSeparator } from '../menu/menu-separator';
import { MenuTrigger } from '../menu/menu-trigger';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import {
  PullRequestSavedViewDialog,
  type PullRequestSavedViewDialogLabels,
  SAVED_VIEW_NAME_MAX_LENGTH,
} from './pull-request-saved-view-dialog';

export interface PullRequestSavedViewItem {
  readonly id: string;
  readonly name: string;
}

export interface PullRequestSavedViewsMenuLabels extends PullRequestSavedViewDialogLabels {
  readonly triggerAriaLabel: string;
  readonly defaultTriggerText: string;
  readonly modifiedAriaLabel: string;
  readonly saveCurrentView: string;
  readonly updateSavedView: string;
  readonly renameView: string;
  readonly deleteView: string;
  readonly duplicateNameError: string;
  readonly nameTooLongError: string;
}

export interface PullRequestSavedViewsMenuProps {
  readonly views: readonly PullRequestSavedViewItem[];
  readonly activeViewId: string | null;
  readonly modified: boolean;
  readonly suggestedName?: string;
  readonly labels: PullRequestSavedViewsMenuLabels;
  readonly onSelectView: (id: string) => void;
  readonly onCreateView: (name: string) => void;
  readonly onUpdateView: (id: string) => void;
  readonly onRenameView: (id: string, name: string) => void;
  readonly onDeleteView: (id: string) => void;
}

function getSavedViewNameError(
  editor: { readonly id?: string; readonly name: string } | null,
  views: readonly PullRequestSavedViewItem[],
  labels: Pick<PullRequestSavedViewsMenuLabels, 'duplicateNameError' | 'nameTooLongError'>,
): string | null {
  if (!editor) {
    return null;
  }
  const trimmed = editor.name.trim();
  if (trimmed.length === 0) {
    return null;
  }
  if (trimmed.length > SAVED_VIEW_NAME_MAX_LENGTH) {
    return labels.nameTooLongError;
  }
  const lower = trimmed.toLowerCase();
  return views.some((v) => v.id !== editor.id && v.name.trim().toLowerCase() === lower)
    ? labels.duplicateNameError
    : null;
}

export const PullRequestSavedViewsMenu = memo(function PullRequestSavedViewsMenu({
  views,
  activeViewId,
  modified,
  suggestedName = '',
  labels,
  onSelectView,
  onCreateView,
  onUpdateView,
  onRenameView,
  onDeleteView,
}: PullRequestSavedViewsMenuProps) {
  const [editor, setEditor] = useState<{ readonly id?: string; readonly name: string } | null>(
    null,
  );
  const selectedView = views.find((view) => view.id === activeViewId);
  const nameError = getSavedViewNameError(editor, views, labels);

  const handleOpenCreate = usePersistCallback(() => setEditor({ name: suggestedName }));
  const handleOpenRename = usePersistCallback(() => {
    if (selectedView) {
      setEditor({ id: selectedView.id, name: selectedView.name });
    }
  });
  const handleUpdate = usePersistCallback(() => {
    if (selectedView) {
      onUpdateView(selectedView.id);
    }
  });
  const handleDelete = usePersistCallback(() => {
    if (selectedView) {
      onDeleteView(selectedView.id);
    }
  });
  const handleCloseEditor = usePersistCallback(() => setEditor(null));
  const handleNameChange = usePersistCallback((name: string) => {
    setEditor((current) => (current ? { ...current, name } : null));
  });
  const handleSubmitEditor = usePersistCallback(() => {
    const trimmed = editor?.name.trim();
    if (!editor || !trimmed || nameError) {
      return;
    }
    if (editor.id) {
      onRenameView(editor.id, trimmed);
    } else {
      onCreateView(trimmed);
    }
    setEditor(null);
  });

  const handleSelectViewClick = usePersistCallback((event: MouseEvent<HTMLElement>) => {
    const viewId = event.currentTarget.dataset.viewId;
    if (viewId) {
      onSelectView(viewId);
    }
  });

  return (
    <>
      <Menu>
        <SharedTooltipTrigger label={selectedView?.name ?? labels.triggerAriaLabel}>
          <MenuTrigger
            render={<Button variant="outline" />}
            aria-label={`${selectedView?.name ?? labels.defaultTriggerText} (${labels.triggerAriaLabel})`}
          >
            <Bookmark aria-hidden className="size-4" />
            <span className="max-w-40 truncate">
              {selectedView?.name ?? labels.defaultTriggerText}
            </span>
            {modified ? (
              <>
                <span aria-hidden>*</span>
                <span className="sr-only">{labels.modifiedAriaLabel}</span>
              </>
            ) : null}
            <ChevronDown aria-hidden className="size-3 shrink-0" />
          </MenuTrigger>
        </SharedTooltipTrigger>
        <MenuPopup align="start">
          {views.map((view) => (
            <SharedTooltipTrigger key={view.id} label={view.name} side="right">
              <MenuItem data-view-id={view.id} onClick={handleSelectViewClick}>
                {selectedView?.id === view.id && !modified ? (
                  <Check aria-hidden />
                ) : (
                  <Bookmark aria-hidden />
                )}
                <MenuItemLabel>{view.name}</MenuItemLabel>
              </MenuItem>
            </SharedTooltipTrigger>
          ))}
          {views.length > 0 ? <MenuSeparator /> : null}
          <MenuItem onClick={handleOpenCreate}>
            <Plus aria-hidden />
            <span>{labels.saveCurrentView}</span>
          </MenuItem>
          {selectedView ? (
            <>
              {modified ? (
                <MenuItem onClick={handleUpdate}>{labels.updateSavedView}</MenuItem>
              ) : null}
              <MenuItem onClick={handleOpenRename}>{labels.renameView}</MenuItem>
              <MenuItem variant="destructive" onClick={handleDelete}>
                {labels.deleteView}
              </MenuItem>
            </>
          ) : null}
        </MenuPopup>
      </Menu>
      <PullRequestSavedViewDialog
        open={editor !== null}
        mode={editor?.id ? 'rename' : 'create'}
        name={editor?.name ?? ''}
        error={nameError}
        labels={labels}
        onNameChange={handleNameChange}
        onClose={handleCloseEditor}
        onSubmit={handleSubmitEditor}
      />
    </>
  );
});
