import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { WorkspaceFileTree } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { type ReactNode, useMemo, useState } from 'react';
import { IConversationService } from '../conversation/contract/conversation.interface';
import { conversationMessages } from './conversation-i18n';
import { useWorkspaceFilesTree } from './use-workspace-files-tree';
import {
  WorkspaceFilePreviewPane,
  type WorkspaceFileWebContent,
} from './workspace-file-preview-pane';

export type { WorkspaceFileWebContent };

export interface WorkspaceFilesViewProps {
  readonly mode: 'directory' | 'file';
  readonly filePath?: string;
  readonly grantId?: string;
  readonly folderTrail?: string;
  readonly onOpenFile: (path: string) => void;
  readonly onFolderTrailChange?: (trail: string) => void;
  readonly onOpenInEditor?: (cwd: string) => void;
  readonly renderWebPreview?: (content: WorkspaceFileWebContent) => ReactNode;
}

export const WorkspaceFilesView = observer(function WorkspaceFilesView({
  mode,
  filePath,
  grantId,
  folderTrail,
  onOpenFile,
  onFolderTrailChange,
  onOpenInEditor,
  renderWebPreview,
}: WorkspaceFilesViewProps) {
  const conversation = useService(IConversationService);
  const t = useTranslator(conversationMessages);
  const [treeOpen, setTreeOpen] = useState(false);

  const tree = useWorkspaceFilesTree({
    conversation,
    conversationId: conversation.model.conversationId,
    grantId,
    folderTrail,
    rootLabel: t('filesRoot'),
    onFolderTrailChange,
  });

  const treeLabels = useMemo(
    () => ({
      rootLabel: t('filesRoot'),
      filterPlaceholder: t('filesFilterPlaceholder'),
      openInEditor: t('filesOpenInEditor'),
      emptyTitle: t('filesEmptyTitle'),
      emptyDescription: t('filesEmptyDescription'),
      truncatedNotice: t('filesTruncatedNotice'),
      loading: t('filesLoading'),
    }),
    [t],
  );

  const handleToggleTree = usePersistCallback(() => setTreeOpen((prev) => !prev));
  const handlePreviewNavigateDirectory = usePersistCallback((nextPath: string) => {
    tree.navigateDirectory(nextPath);
    setTreeOpen(true);
  });
  const handleOpenEditor = usePersistCallback(() => {
    if (conversation.model.cwd) {
      onOpenInEditor?.(conversation.model.cwd);
    }
  });

  const treePane = (
    <WorkspaceFileTree
      currentPath={tree.currentDir}
      folderTrail={folderTrail}
      entries={tree.entries}
      childrenByPath={tree.childrenByPath}
      expandedPaths={tree.expanded}
      activeFilePath={filePath}
      truncated={tree.truncated}
      loading={tree.loading}
      labels={treeLabels}
      onNavigateDirectory={tree.navigateDirectory}
      onToggleDirectory={tree.toggleFolder}
      onOpenFile={onOpenFile}
      onOpenInEditor={onOpenInEditor && conversation.model.cwd ? handleOpenEditor : undefined}
    />
  );

  if (mode === 'file' && filePath) {
    return (
      <WorkspaceFilePreviewPane
        filePath={filePath}
        grantId={grantId}
        treeOpen={treeOpen}
        treeSlot={treePane}
        onToggleTree={handleToggleTree}
        onNavigateDirectory={handlePreviewNavigateDirectory}
        renderWebPreview={renderWebPreview}
      />
    );
  }
  return treePane;
});
