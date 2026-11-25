import { useTranslator } from '@batonai/ui';
import { Alert, Button, Empty } from '@batonai/ui/components';
import { memo } from 'react';
import type { SideTab } from '../../agent-conversation/agent-conversation.interface';
import { conversationMessages } from '../i18n';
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
  const t = useTranslator(conversationMessages);
  if (!tab) {
    return (
      <div className="flex min-h-0 flex-1 items-center justify-center p-4">
        <Empty
          title={t('previewEmptyTitle')}
          description={t('previewEmptyDesc')}
          density="compact"
          action={
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Button size="xs" variant="outline" onClick={onOpenFile}>
                {t('sideActionOpenFile')}
              </Button>
              <Button size="xs" variant="ghost" onClick={onShowWeb}>
                {t('openWebAction')}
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
          <Alert variant="info" title={t('fileFromOriginalWorkdir')} />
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
