import { Alert, Button, Empty } from '@batonai/ui/components';
import { memo } from 'react';
import type { SideTab } from '../../agent-conversation/agent-conversation.interface';
import { ConversationAttachmentPreview } from './conversation-attachment-preview';
import { SideWebPreview } from './side-web-preview';
import { WorkspaceFilePreview } from './workspace-file-preview';

interface ConversationSidePreviewProps {
  readonly conversationId: string;
  readonly tab?: SideTab;
  readonly activeKey?: string;
  readonly cwd?: string;
  readonly onOpenFile: () => void;
  readonly onShowWeb: () => void;
  readonly onCloseFile: () => void;
}

export const ConversationSidePreview = memo(function ConversationSidePreview({
  conversationId,
  tab,
  activeKey,
  cwd,
  onOpenFile,
  onShowWeb,
  onCloseFile,
}: ConversationSidePreviewProps) {
  if (!tab) {
    return (
      <div className="flex min-h-0 flex-1 items-center justify-center p-4">
        <Empty
          title="暂无打开的预览"
          description="打开文件、网页或点击对话中的文件路径以在此预览。"
          density="compact"
          action={
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Button size="xs" variant="outline" onClick={onOpenFile}>
                打开文件…
              </Button>
              <Button size="xs" variant="ghost" onClick={onShowWeb}>
                打开网页…
              </Button>
            </div>
          }
        />
      </div>
    );
  }
  if (tab.kind === 'file') {
    return (
      <div className="baton-scrollbar min-h-0 flex-1 overflow-auto p-3">
        {tab.grantId || cwd === tab.root ? (
          <WorkspaceFilePreview
            conversationId={conversationId}
            path={tab.path}
            active={activeKey === tab.key}
            line={tab.line}
            grantId={tab.grantId}
            onClose={onCloseFile}
          />
        ) : (
          <Alert variant="info" title="此文件属于原工作目录" />
        )}
      </div>
    );
  }
  if (tab.kind === 'attachment') {
    return (
      <div className="baton-scrollbar min-h-0 flex-1 overflow-auto p-3">
        {activeKey === tab.key && (
          <ConversationAttachmentPreview fileId={tab.fileId} name={tab.name} />
        )}
      </div>
    );
  }
  if (tab.kind === 'web') {
    return activeKey === tab.key ? <SideWebPreview url={tab.url} /> : null;
  }
  return null;
});
