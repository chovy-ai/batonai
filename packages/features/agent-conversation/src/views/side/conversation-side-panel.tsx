import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import { Alert, Tabs } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useState } from 'react';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import { useConversationCapabilities } from '../conversation-capabilities-context';
import { ConversationChangesView } from './conversation-changes-view';
import { ConversationSideActions } from './conversation-side-actions';
import { ConversationSidePreview } from './conversation-side-preview';
import { ConversationSideTabContent } from './conversation-side-tab-content';
import {
  isPreviewTab,
  isSecondarySideTab,
  PREVIEW_PLACEHOLDER_KEY,
  resolveSideActiveKey,
  resolveSideTabForKey,
  secondaryTabLabel,
} from './conversation-side-tab-utils';
import { ConversationWorkspaceBrowser } from './conversation-workspace-browser';
import { SideWebAddressDialog } from './side-web-address-dialog';
import type { useConversationSide } from './use-conversation-side';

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
  const { sideConversationEntries } = useConversationCapabilities();
  const layout = service.sideLayout(conversationId);
  const [showAddress, setShowAddress] = useState(false);
  const [previewSelected, setPreviewSelected] = useState(false);
  const cwd =
    service.list.summaries.get(conversationId)?.cwd ??
    service.conversation(conversationId)?.summary?.cwd;
  const layoutError = service.sideLayoutError(conversationId);

  const previewTabs = layout.tabs.filter(isPreviewTab);
  const activePreviewTab =
    previewTabs.find((tab) => tab.key === layout.active) ?? previewTabs.at(-1);
  const changesTab = layout.tabs.find((tab) => tab.kind === 'changes');
  const workspaceTab = layout.tabs.find((tab) => tab.kind === 'folder' && !tab.root);

  const change = usePersistCallback((key: string) => {
    if (key === PREVIEW_PLACEHOLDER_KEY) {
      if (activePreviewTab) {
        setPreviewSelected(false);
        service.activateSideTab(conversationId, activePreviewTab);
      } else {
        setPreviewSelected(true);
      }
      return;
    }
    setPreviewSelected(false);
    const tab = resolveSideTabForKey(key, layout.tabs, changesTab, workspaceTab);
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
  const openFile = usePersistCallback(() => void service.chooseSidePreview(conversationId, 'file'));
  const openWeb = usePersistCallback((address: string) => {
    const valid = service.openSideWebTab(conversationId, address);
    if (valid) {
      setShowAddress(false);
      setPreviewSelected(false);
    }
    return valid;
  });

  const primaryItems = [
    {
      value: 'changes',
      label: '变更',
      content: (
        <div className="baton-scrollbar min-h-0 flex-1 overflow-auto p-3">
          <ConversationChangesView conversationId={conversationId} path={changesTab?.path} />
        </div>
      ),
    },
    {
      value: 'workspace',
      label: '文件',
      disabled: !cwd,
      content: (
        <div className="baton-scrollbar min-h-0 flex-1 overflow-auto p-3">
          {cwd ? (
            <ConversationWorkspaceBrowser
              conversationId={conversationId}
              root={cwd}
              path={workspaceTab?.kind === 'folder' ? workspaceTab.path : '.'}
            />
          ) : (
            <Alert variant="info" title="尚未关联工作目录" />
          )}
        </div>
      ),
    },
    {
      value: activePreviewTab ? activePreviewTab.key : PREVIEW_PLACEHOLDER_KEY,
      label: '预览',
      closable: Boolean(activePreviewTab),
      content: (
        <ConversationSidePreview
          conversationId={conversationId}
          tab={activePreviewTab}
          activeKey={layout.active}
          cwd={cwd}
          onOpenFile={openFile}
          onShowWeb={showWeb}
          onCloseFile={closeFile}
        />
      ),
    },
  ];

  const secondaryItems = layout.tabs
    .filter((tab) =>
      isSecondarySideTab(
        tab,
        activePreviewTab?.key,
        Boolean(sideConversationEntries),
        layout.active,
      ),
    )
    .map((tab) => {
      const row = tab.kind === 'side' ? service.list.summaries.get(tab.conversationId) : undefined;
      return {
        value: tab.key,
        label: secondaryTabLabel(tab, row?.title),
        disabled: tab.kind === 'folder' ? !cwd && !tab.grantId : undefined,
        needsAttention: tab.kind === 'side' ? row?.status === 'running' : undefined,
        closable: true,
        content: (
          <ConversationSideTabContent
            conversationId={conversationId}
            tabScope={tabScope}
            tab={tab}
            activeKey={layout.active}
            cwd={cwd}
            side={side}
            onBackToSides={showSides}
            onOpenFile={openFile}
            onShowWeb={showWeb}
            onCloseFile={closeFile}
          />
        ),
      };
    });

  const items = [...primaryItems, ...secondaryItems];
  const activeKey = resolveSideActiveKey({
    previewSelected,
    activePreviewKey: activePreviewTab?.key,
    layoutActive: layout.active,
    itemValues: items.map((item) => item.value),
  });

  return !layout.open ? null : (
    <div className="flex min-h-0 flex-1 flex-col">
      {layoutError && (
        <div className="px-3 pt-2">
          <Alert variant="destructive" title="无法更新右侧面板">
            {layoutError}
          </Alert>
        </div>
      )}
      <Tabs
        label="会话资源视图"
        appearance="underline"
        layout="fill"
        value={activeKey}
        onValueChange={change}
        onClose={close}
        toolbarEnd={<ConversationSideActions conversationId={conversationId} onOpenWeb={showWeb} />}
        items={items}
        keepMounted
      />
      {showAddress && <SideWebAddressDialog onOpen={openWeb} onClose={closeWeb} />}
    </div>
  );
});
