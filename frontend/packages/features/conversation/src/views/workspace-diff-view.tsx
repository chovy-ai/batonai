import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { DiffSurface, type DiffViewMode } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useEffect, useMemo, useRef } from 'react';
import { IConversationService } from '../conversation/contract/conversation.interface';
import { conversationMessages } from './conversation-i18n';
import { useWorkspaceDiffState } from './use-workspace-diff-state';

export interface WorkspaceDiffPreferences {
  readonly mode?: DiffViewMode;
  readonly wordWrap?: boolean;
  readonly ignoreWhitespace?: boolean;
  readonly hideTestFiles?: boolean;
  readonly filesCollapsed?: boolean;
}

export interface WorkspaceDiffViewProps {
  readonly targetPath?: string;
  readonly defaultPreferences?: WorkspaceDiffPreferences;
  readonly onOpenFile?: (path: string) => void;
}

export const WorkspaceDiffView = observer(function WorkspaceDiffView({
  targetPath,
  defaultPreferences,
  onOpenFile,
}: WorkspaceDiffViewProps) {
  const conversation = useService(IConversationService);
  const t = useTranslator(conversationMessages);
  const diff = useWorkspaceDiffState(conversation);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!targetPath || !rootRef.current) {
      return;
    }
    const matched = diff.changeFiles.find(
      (item) => item.path === targetPath || item.movePath === targetPath,
    );
    if (matched) {
      diff.selectFile(matched.id);
      const cards = rootRef.current.querySelectorAll<HTMLElement>('[data-diff-path]');
      for (const card of cards) {
        if (card.dataset.diffPath === matched.path) {
          card.scrollIntoView?.({ block: 'nearest' });
          break;
        }
      }
    }
  }, [diff.changeFiles, diff.selectFile, targetPath]);

  const handleCopyPath = usePersistCallback((path: string) => {
    void navigator.clipboard?.writeText(path);
  });

  const labels = useMemo(
    () => ({
      scopeLabel: t('resources'),
      filesHeader: t('filesRoot'),
      toggleFileTree: t('diffToggleTree'),
      unifiedLabel: t('diffUnified'),
      splitLabel: t('diffSplit'),
      wordWrap: t('diffWordWrap'),
      collapseAll: t('diffCollapseAll'),
      expandAll: t('diffExpandAll'),
      refresh: t('diffRefresh'),
      copyPath: t('fileCopyPath'),
      copiedPath: t('fileCopiedPath'),
      openFile: t('diffOpenFile'),
      loadingDiff: t('diffLoading'),
      emptyDiff: t('diffEmptyContent'),
      emptyTitle: t('diffEmptyTitle'),
      emptyDescription: t('diffEmptyDescription'),
    }),
    [t],
  );

  return (
    <div
      ref={rootRef}
      data-slot="workspace-diff-view"
      className="flex h-full min-h-0 flex-col bg-background"
    >
      <DiffSurface
        files={diff.changeFiles}
        loading={diff.refreshing}
        initialMode={defaultPreferences?.mode}
        initialWordWrap={defaultPreferences?.wordWrap}
        initialIgnoreWhitespace={defaultPreferences?.ignoreWhitespace}
        initialHideTestFiles={defaultPreferences?.hideTestFiles}
        initialFilesCollapsed={defaultPreferences?.filesCollapsed}
        labels={labels}
        onRefresh={diff.refresh}
        onCopyPath={handleCopyPath}
        onOpenFile={onOpenFile}
      />
    </div>
  );
});
