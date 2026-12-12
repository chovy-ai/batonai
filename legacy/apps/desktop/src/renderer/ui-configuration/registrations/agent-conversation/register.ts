import { getService, type IInstantiationService } from '@batonai/bedrock/di';
import { EmptyDispose } from '@batonai/bedrock/dispose';
import { IAgentConversationService } from '@batonai/feature-agent-conversation';
import {
  agentConversationJobs,
  agentConversationServiceIds,
  configureAgentConversationFeature,
} from '@batonai/feature-agent-conversation/register';
import { type JobContribution, LifecyclePhase } from '@batonai/infra';
import { MessageSquare, Pencil } from '@batonai/ui/icons';
import { desktopMessages } from '../../../desktop-i18n';
import { IUiConfigurationService, type UIPageRegistration } from '../../ui-configuration.interface';
import { ConversationNavigationJob } from './conversation-navigation-job';
import { ConversationRoute } from './conversation-route';
import { conversationRoutes } from './conversation-routes';
import { findReusableEmptyDraftTab } from './empty-draft-tab';

export const agentConversationModule = {
  configureServices: configureAgentConversationFeature,
  serviceIds: agentConversationServiceIds,
  jobs: [
    ...agentConversationJobs,
    [LifecyclePhase.Ready, ConversationNavigationJob],
  ] satisfies readonly JobContribution[],
  createTab(services: IInstantiationService) {
    const conversations = getService(services, IAgentConversationService);
    const ui = getService(services, IUiConfigurationService);
    const reusable = findReusableEmptyDraftTab(ui, conversations);
    if (reusable) {
      return reusable.pageId === conversationRoutes.draft
        ? { pageId: conversationRoutes.draft, params: { draftKey: reusable.draftKey } }
        : { pageId: conversationRoutes.list };
    }
    const draftKey = conversations.createDraft();
    return { pageId: conversationRoutes.draft, params: { draftKey } };
  },
  pages: [
    {
      id: conversationRoutes.list,
      path: '/conversations',
      title: '对话',
      icon: MessageSquare,
      navigation: { area: 'primary', order: 10, keepChildRoute: true },
      component: ConversationRoute,
      retainForTab: (_params, services, tabScope) => {
        const conversations = getService(services, IAgentConversationService);
        conversations.renewLandingDraft(tabScope);
        return EmptyDispose;
      },
      onCloseTab: (_params, services, tabScope) =>
        getService(services, IAgentConversationService).releaseLandingDraft(tabScope),
    },
    {
      id: conversationRoutes.detail,
      path: '/conversations/:conversationId',
      title: '对话详情',
      icon: MessageSquare,
      ownerPageId: conversationRoutes.list,
      component: ConversationRoute,
      resolveTitle: ({ conversationId }, services) => {
        const list = getService(services, IAgentConversationService).list;
        return conversationId
          ? list.summaries.get(conversationId)?.title.trim() ||
              desktopMessages.t('untitledConversation')
          : undefined;
      },
      retain: ({ conversationId }, services) =>
        conversationId
          ? getService(services, IAgentConversationService).open(conversationId)
          : undefined,
    },
    {
      id: conversationRoutes.draft,
      path: '/conversations/new/:draftKey',
      title: '新对话',
      icon: Pencil,
      transient: true,
      ownerPageId: conversationRoutes.list,
      component: ConversationRoute,
      retainForTab: ({ draftKey }, services) => {
        if (draftKey) {
          getService(services, IAgentConversationService).createDraft(undefined, draftKey);
          return EmptyDispose;
        }
        return undefined;
      },
      onCloseTab: ({ draftKey }, services) => {
        if (draftKey) {
          getService(services, IAgentConversationService).discardDraft(draftKey);
        }
      },
    },
  ] satisfies readonly UIPageRegistration[],
};
