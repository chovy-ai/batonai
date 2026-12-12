import {
  ConversationSubtasksView,
  EmbeddedThreadView,
  WorkspaceDiffView,
  WorkspaceFilesView,
  type WorkspaceFileWebContent,
} from '@batonai/feature-conversation/views';
import { WorkspaceRightPanel } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { type ReactNode, useMemo } from 'react';
import { WebPreviewSurface } from '../../host-web-preview/views/web-preview-surface';
import type { RightPanelSurface } from '../shell.interface';
import { useRightPanelHost } from './use-right-panel-host';

export interface RightPanelHostProps {
  readonly showTrafficLightInset?: boolean;
  readonly diffTargetPath?: string;
  readonly onNavigateConversation?: (conversationId: string) => void;
}

function renderActiveSurface(
  surface: RightPanelSurface | undefined,
  host: ReturnType<typeof useRightPanelHost>,
  renderFileWebPreview: (content: WorkspaceFileWebContent) => ReactNode,
  diffTargetPath?: string,
) {
  if (!surface) {
    return null;
  }
  switch (surface.kind) {
    case 'subtasks':
      return <ConversationSubtasksView onOpenSubtask={host.handleOpenSubtask} />;
    case 'thread':
      return (
        <EmbeddedThreadView
          targetId={surface.targetId}
          threadKind={surface.threadKind}
          ownerKind={surface.ownerKind}
          title={surface.title ?? host.t('rightPanelSideChat')}
          onClose={host.handleCloseActiveSurface}
        />
      );
    case 'files':
      return (
        <WorkspaceFilesView
          mode="directory"
          folderTrail={surface.folderTrail}
          onOpenFile={host.handleOpenFile}
          onFolderTrailChange={host.handleFolderTrailChange}
          onOpenInEditor={host.handleOpenInEditor}
        />
      );
    case 'file':
      return (
        <WorkspaceFilesView
          mode="file"
          filePath={surface.path}
          grantId={surface.grantId}
          onOpenFile={host.handleOpenFile}
          onOpenInEditor={host.handleOpenInEditor}
          renderWebPreview={renderFileWebPreview}
        />
      );
    case 'diff':
      return <WorkspaceDiffView targetPath={diffTargetPath} onOpenFile={host.handleOpenFile} />;
    case 'preview':
      return (
        <WebPreviewSurface
          viewId={surface.id}
          active={host.shell.model.rightPanelOpen}
          url={surface.url}
          onUrlChange={host.handlePreviewUrlChange}
        />
      );
  }
}

export const RightPanelHost = observer(function RightPanelHost({
  showTrafficLightInset = false,
  diffTargetPath,
  onNavigateConversation,
}: RightPanelHostProps) {
  const host = useRightPanelHost(onNavigateConversation);
  const { shell, activeSurface } = host;

  const renderFileWebPreview = useMemo(
    () => (content: WorkspaceFileWebContent) =>
      activeSurface ? (
        <WebPreviewSurface
          viewId={`file-preview:${activeSurface.id}`}
          active={shell.model.rightPanelOpen}
          embeddedContent={content}
        />
      ) : null,
    [activeSurface, shell.model.rightPanelOpen],
  );

  return (
    <WorkspaceRightPanel
      open={shell.model.rightPanelOpen}
      width={shell.model.rightPanelWidth}
      maximized={shell.model.rightPanelMaximized}
      showTrafficLightInset={showTrafficLightInset}
      labels={host.labels}
      surfaces={host.surfaces}
      activeSurfaceId={shell.model.rightPanelActiveSurfaceId}
      createActions={host.createActions}
      addMenuRequestId={shell.model.addSurfaceMenuRequestId}
      onClose={host.handleClose}
      onWidthChange={host.handleWidthChange}
      onToggleMaximized={host.handleToggleMaximized}
      onActivateSurface={host.handleActivate}
      onCloseSurface={host.handleCloseSurface}
      onCreateSurface={host.handleCreateSurface}
      onContextAction={host.handleContextAction}
      onMoveSurface={host.handleMoveSurface}
      onSelectedIdsChange={host.handleSelectedIdsChange}
    >
      {renderActiveSurface(activeSurface, host, renderFileWebPreview, diffTargetPath)}
    </WorkspaceRightPanel>
  );
});
