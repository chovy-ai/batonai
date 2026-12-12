import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import type { ComposerEditorHandle } from '@batonai/ui/components';
import {
  Banner,
  Button,
  ConversationWelcome,
  DetailLayout,
  EmptyState,
  PageHeader,
  Tooltip,
  useConversationSplitContext,
} from '@batonai/ui/components';
import { ArrowLeft, PanelRight } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useRef, useState } from 'react';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import { AgentMessageComposer } from '../composer/agent-message-composer';
import { conversationDetailState } from '../conversation-view-state';
import { conversationMessages } from '../i18n';
import { NewConversationSidePanel } from '../side/new-conversation-side-panel';

interface NewConversationPanelProps {
  readonly draftKey: string;
  readonly tabScope: object;
  readonly onOpenList: () => void;
}

export const NewConversationPanel = observer(function NewConversationPanel({
  draftKey,
  tabScope,
  onOpenList,
}: NewConversationPanelProps) {
  const t = useTranslator(conversationMessages);
  const service = useService(IAgentConversationService);
  const split = useConversationSplitContext();
  const draft = service.draft(draftKey);
  const editorRef = useRef<ComposerEditorHandle>(null);
  const view = conversationDetailState(tabScope, draftKey);
  const [sideOpen, setSideOpen] = useState(() => view.draftSideOpen ?? Boolean(draft?.sidePending));
  const changeSide = usePersistCallback((open: boolean) => {
    view.draftSideOpen = open;
    setSideOpen(open);
  });
  const toggleSide = usePersistCallback(() => changeSide(!sideOpen));
  const retryProviders = usePersistCallback(() => service.loadProviders());
  const { providers, providersStatus, providersError } = service.providers;
  const available = providers.some(
    ({ provider, available }) => provider === draft?.provider && available,
  );
  const providerUnavailable = {
    idle: t('loadingAgents'),
    loading: t('loadingAgents'),
    error: t('retryLoadAgentsToSend'),
    ready: available ? undefined : t('selectAvailableAgent'),
  }[providersStatus];
  const continuingFirstSend = draft?.conversationId || (draft?.uncertain && !draft.sidePending);
  const blockedReason = continuingFirstSend
    ? undefined
    : !draft?.cwd
      ? t('selectWorkdirFirst')
      : providerUnavailable;
  const showBack = Boolean(split?.isSinglePane);

  return (
    <DetailLayout
      bodyLayout="fill"
      headerPlacement="content"
      inspectorPadding="none"
      inspectorSurface="canvas"
      inspectorTitle={t('sidePanelTitle')}
      inspectorOpen={sideOpen}
      onInspectorOpenChange={changeSide}
      inspector={
        sideOpen && (
          <NewConversationSidePanel draftKey={draftKey} blocked={Boolean(blockedReason)} />
        )
      }
      header={
        (showBack || draft) && (
          <PageHeader
            title={t('newConversation')}
            leading={
              showBack && (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={t('backToConversationList')}
                  onClick={onOpenList}
                >
                  <ArrowLeft aria-hidden="true" />
                </Button>
              )
            }
            actions={
              draft && (
                <Tooltip content={sideOpen ? t('collapseSidePanel') : t('expandSidePanel')}>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={sideOpen ? t('closeSidePanel') : t('openSidePanel')}
                    aria-expanded={sideOpen}
                    onClick={toggleSide}
                  >
                    <PanelRight size={16} aria-hidden="true" />
                  </Button>
                </Tooltip>
              )
            }
          />
        )
      }
    >
      {!draft ? (
        <EmptyState
          title={t('newConversationClosed')}
          action={<Button onClick={onOpenList}>{t('backToConversationList')}</Button>}
        />
      ) : (
        <>
          {providersStatus === 'error' && (
            <Banner
              variant="warning"
              title={t('loadAgentsFailed')}
              description={providersError?.message}
              action={
                <Button variant="outline" size="xs" onClick={retryProviders}>
                  {t('retry')}
                </Button>
              }
            />
          )}
          <ConversationWelcome
            title={t('welcomeTitle')}
            composer={
              <AgentMessageComposer
                id={draftKey}
                editorRef={editorRef}
                blockedReason={blockedReason}
              />
            }
          />
        </>
      )}
    </DetailLayout>
  );
});
