import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Alert, Tabs } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useState } from 'react';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import { useConversationCapabilities } from '../conversation-capabilities-context';
import { conversationMessages } from '../i18n';
import { ConversationChangesView } from './conversation-changes-view';
import { ConversationSideActions } from './conversation-side-actions';
import { ConversationSidePreview } from './conversation-side-preview';
import { ConversationSidePullRequests } from './conversation-side-pull-requests';
import { ConversationSideTabContent } from './conversation-side-tab-content';
import {
  findSidePrimaryTabs,
  isSecondarySideTab,
  PREVIEW_PLACEHOLDER_KEY,
  PULL_REQUESTS_PLACEHOLDER_KEY,
  resolveSideActiveKey,
  resolveSideSelection,
  type SidePlaceholderTab,
  secondaryTabLabel,
} from './conversation-side-tab-utils';
import { ConversationWorkspaceBrowser } from './conversation-workspace-browser';
import { SideWebAddressDialog } from './side-web-address-dialog';
import type { useConversationSide } from './use-conversation-side';

interface ConversationSidePanelProps {
  readonly conversationId: string;
  readonly tabScope: object;
  readonly side: ReturnType<typeof useConversationSide>;
  readonly placeholderTab: SidePlaceholderTab;
  readonly onPlaceholderTabChange: (tab: SidePlaceholderTab) => void;
}

export const ConversationSidePanel = observer(function ConversationSidePanel({
  conversationId,
  tabScope,
  side,
  placeholderTab,
  onPlaceholderTabChange: setPlaceholderTab,
}: ConversationSidePanelProps) {
  const t = useTranslator(conversationMessages);
  const service = useService(IAgentConversationService);
  const { sideConversationEntries } = useConversationCapabilities();
  const layout = service.sideLayout(conversationId);
  const [showAddress, setShowAddress] = useState(false);
  const cwd =
    service.list.summaries.get(conversationId)?.cwd ??
    service.conversation(conversationId)?.summary?.cwd;
  const layoutError = service.sideLayoutError(conversationId);
  const primary = findSidePrimaryTabs(layout.tabs, layout.active);
  const { activePreviewTab, changesTab, workspaceTab } = primary;
  const change = usePersistCallback((key: string) => {
    const selection = resolveSideSelection(key, layout.tabs, primary);
    setPlaceholderTab(selection.placeholder);
    if (selection.tab) {
      service.activateSideTab(conversationId, selection.tab);
    }
  });
  const openChanges = usePersistCallback(() => change('changes'));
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
      setPlaceholderTab(null);
    }
    return valid;
  });

  const primaryItems = [
    {
      value: 'changes',
      label: t('sideTabChanges'),
      content: (
        <div className="baton-scrollbar min-h-0 flex-1 overflow-auto p-2.5">
          <ConversationChangesView conversationId={conversationId} path={changesTab?.path} />
        </div>
      ),
    },
    {
      value: PULL_REQUESTS_PLACEHOLDER_KEY,
      label: t('sideTabPullRequests'),
      content: <ConversationSidePullRequests onOpenChanges={openChanges} />,
    },
    {
      value: 'workspace',
      label: t('sideTabFiles'),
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
            <Alert variant="info" title={t('noWorkdirLinked')} />
          )}
        </div>
      ),
    },
    {
      value: activePreviewTab ? activePreviewTab.key : PREVIEW_PLACEHOLDER_KEY,
      label: t('sideTabPreview'),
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
  ].filter(
    (item) => item.value !== PULL_REQUESTS_PLACEHOLDER_KEY || placeholderTab === 'pull_requests',
  );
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
    placeholderTab,
    activePreviewKey: activePreviewTab?.key,
    layoutActive: layout.active,
    itemValues: items.map((item) => item.value),
  });

  return !layout.open ? null : (
    <div className="flex min-h-0 flex-1 flex-col">
      {layoutError && (
        <div className="px-3 pt-2">
          <Alert variant="destructive" title={t('sidePanelUpdateFailed')}>
            {layoutError}
          </Alert>
        </div>
      )}
      <Tabs
        label={t('sideResourceViewRegion')}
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
