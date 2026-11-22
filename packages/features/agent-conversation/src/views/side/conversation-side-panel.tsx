import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import { Alert, Tabs } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useState } from 'react';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import { conversationTitle } from '../conversation-presentation';
import { ConversationAttachmentPreview } from './conversation-attachment-preview';
import { ConversationChangesView } from './conversation-changes-view';
import { ConversationResourceList } from './conversation-resource-list';
import { ConversationSideActions } from './conversation-side-actions';
import { ConversationWorkspaceBrowser } from './conversation-workspace-browser';
import { SideConversation } from './side-conversation';
import { SideConversationList } from './side-conversation-list';
import { SideWebAddressDialog } from './side-web-address-dialog';
import { SideWebPreview } from './side-web-preview';
import type { useConversationSide } from './use-conversation-side';
import { WorkspaceFilePreview } from './workspace-file-preview';

interface ConversationSidePanelProps {
  readonly conversationId: string;
  readonly tabScope: object;
  readonly side: ReturnType<typeof useConversationSide>;
}

export const ConversationSidePanel = observer(function ConversationSidePanel({
  conversationId,
  tabScope,
  side,
}: ConversationSidePanelProps) {
  const service = useService(IAgentConversationService);
  const layout = service.sideLayout(conversationId);
  const [showAddress, setShowAddress] = useState(false);
  const cwd =
    service.list.summaries.get(conversationId)?.cwd ??
    service.conversation(conversationId)?.summary?.cwd;
  const layoutError = service.sideLayoutError(conversationId);
  const { select, start, retry, creating, error } = side;
  const change = usePersistCallback((key: string) => {
    const tab = layout.tabs.find((entry) => entry.key === key);
    if (tab) {
      service.activateSideTab(conversationId, tab);
    }
  });
  const close = usePersistCallback((key: string) => service.closeSideTab(conversationId, key));
  const closeFile = usePersistCallback(() => {
    if (layout.active) {
      close(layout.active);
    }
  });
  const showSides = usePersistCallback(() =>
    service.activateSideTab(conversationId, { kind: 'sides', key: 'sides' }),
  );
  const showWeb = usePersistCallback(() => setShowAddress(true));
  const closeWeb = usePersistCallback(() => setShowAddress(false));
  const openWeb = usePersistCallback((address: string) => {
    const valid = service.openSideWebTab(conversationId, address);
    if (valid) {
      setShowAddress(false);
    }
    return valid;
  });
  const items = layout.tabs.map((tab) => {
    switch (tab.kind) {
      case 'resources':
        return {
          value: tab.key,
          label: '会话资源',
          content: <ConversationResourceList conversationId={conversationId} />,
        };
      case 'changes':
        return {
          value: tab.key,
          label: '变更',
          closable: true,
          content: <ConversationChangesView conversationId={conversationId} path={tab.path} />,
        };
      case 'sides':
        return {
          value: tab.key,
          label: '旁支',
          content: (
            <SideConversationList
              conversationId={conversationId}
              creating={creating}
              error={error}
              onCreate={start}
              onOpen={select}
              onRetry={retry}
            />
          ),
        };
      case 'side': {
        const row = service.list.summaries.get(tab.conversationId);
        return {
          value: tab.key,
          label: `旁支 · ${conversationTitle(row?.title)}`,
          needsAttention: row?.status === 'running',
          closable: true,
          content: (
            <SideConversation
              conversationId={tab.conversationId}
              tabScope={tabScope}
              onBack={showSides}
            />
          ),
        };
      }
      case 'file':
        return {
          value: tab.key,
          label: tab.path.split('/').pop() ?? tab.path,
          closable: true,
          content:
            tab.grantId || cwd === tab.root ? (
              <WorkspaceFilePreview
                conversationId={conversationId}
                path={tab.path}
                active={layout.active === tab.key}
                line={tab.line}
                grantId={tab.grantId}
                onClose={closeFile}
              />
            ) : (
              <Alert variant="info" title="此文件属于原工作目录" />
            ),
        };
      case 'attachment':
        return {
          value: tab.key,
          label: tab.name,
          closable: true,
          content: layout.active === tab.key && (
            <ConversationAttachmentPreview fileId={tab.fileId} name={tab.name} />
          ),
        };
      case 'web':
        return {
          value: tab.key,
          label: new URL(tab.url).hostname,
          closable: true,
          content: layout.active === tab.key && <SideWebPreview url={tab.url} />,
        };
      default:
        return {
          value: tab.key,
          label: folderTabLabel(tab.root, tab.path),
          disabled: !cwd && !tab.grantId,
          closable: Boolean(tab.root),
          content:
            tab.grantId || (cwd && (!tab.root || cwd === tab.root)) ? (
              <ConversationWorkspaceBrowser
                conversationId={conversationId}
                root={tab.root || cwd || ''}
                path={tab.path}
                grantId={tab.grantId}
              />
            ) : (
              <Alert variant="info" title="无法打开此目录" />
            ),
        };
    }
  });
  return !layout.open ? null : (
    <>
      {layoutError && (
        <Alert variant="destructive" title="无法更新右侧面板">
          {layoutError}
        </Alert>
      )}
      <ConversationSideActions conversationId={conversationId} onOpenWeb={showWeb} />
      <Tabs
        label="会话资源视图"
        value={layout.active}
        onValueChange={change}
        onClose={close}
        items={items}
        keepMounted
      />
      {showAddress && <SideWebAddressDialog onOpen={openWeb} onClose={closeWeb} />}
    </>
  );
});

function folderTabLabel(root: string, path: string): string {
  if (!root) {
    return '工作目录';
  }
  const location = path === '.' ? root : path;
  return location.split('/').filter(Boolean).at(-1) ?? location;
}
