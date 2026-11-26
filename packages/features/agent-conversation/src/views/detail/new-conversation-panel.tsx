import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  Banner,
  Button,
  ConversationWelcome,
  DetailLayout,
  EmptyState,
  Tooltip,
  useConversationSplitContext,
} from '@batonai/ui/components';
import { ArrowLeft, PanelRightClose, PanelRightOpen } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useRef, useState } from 'react';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import { AgentMessageComposer } from '../composer/agent-message-composer';
import { conversationMessages } from '../i18n';
import { NewConversationSidePanel } from '../side/new-conversation-side-panel';

interface NewConversationPanelProps {
  readonly draftKey: string;
  readonly onOpenList: () => void;
}

export const NewConversationPanel = observer(function NewConversationPanel({
  draftKey,
  onOpenList,
}: NewConversationPanelProps) {
  const t = useTranslator(conversationMessages);
  const service = useService(IAgentConversationService);
  const split = useConversationSplitContext();
  const draft = service.draft(draftKey);
  const editorRef = useRef<HTMLTextAreaElement>(null);
  const [sideOpen, setSideOpen] = useState(Boolean(draft?.sidePending));
  const toggleSide = usePersistCallback(() => setSideOpen(!sideOpen));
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
  const blockedReason = !draft?.cwd
    ? t('selectWorkdirFirst')
    : draft.conversationId
      ? undefined
      : providerUnavailable;
  const showBack = Boolean(split?.isSinglePane);

  return (
    <DetailLayout
      bodyLayout="fill"
      headerPlacement="content"
      inspectorPadding="none"
      inspectorTitle={t('sidePanelTitle')}
      inspectorOpen={sideOpen}
      onInspectorOpenChange={setSideOpen}
      inspector={
        sideOpen && (
          <NewConversationSidePanel draftKey={draftKey} blocked={Boolean(blockedReason)} />
        )
      }
      header={
        (showBack || draft) && (
          <div className="flex h-(--baton-page-header-height) shrink-0 items-center justify-between gap-2 px-3">
            <div className="flex items-center gap-1">
              {showBack && (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={t('backToConversationList')}
                  onClick={onOpenList}
                >
                  <ArrowLeft aria-hidden="true" />
                </Button>
              )}
            </div>
            {draft && (
              <div className="flex items-center gap-1">
                <Tooltip content={sideOpen ? t('collapseSidePanel') : t('expandSidePanel')}>
                  <Button
                    variant="subtle"
                    size="icon-xs"
                    aria-label={sideOpen ? t('closeSidePanel') : t('openSidePanel')}
                    aria-expanded={sideOpen}
                    onClick={toggleSide}
                  >
                    {sideOpen ? (
                      <PanelRightClose aria-hidden="true" />
                    ) : (
                      <PanelRightOpen aria-hidden="true" />
                    )}
                  </Button>
                </Tooltip>
              </div>
            )}
          </div>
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
