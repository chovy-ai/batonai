import { getService, type IInstantiationService } from '@batonai/bedrock/di';
import { DisposableStore, EmptyDispose } from '@batonai/bedrock/dispose';
import { type AgentEditValues, IAgentService } from '@batonai/feature-agent';
import { agentJobs, agentServiceIds, configureAgentFeature } from '@batonai/feature-agent/register';
import { type JobContribution, LifecyclePhase } from '@batonai/infra';
import { Bot, Plus } from '@batonai/ui/icons';
import { type ComponentType, createElement } from 'react';
import { desktopMessages } from '../../../desktop-i18n';
import type {
  PageLeaveConfirmation,
  PageParams,
  UIPageRegistration,
} from '../../ui-configuration.interface';
import { AgentChatRoute } from './agent-chat-route';
import { AgentFeedbackJob } from './agent-feedback-job';
import { AgentRoute } from './agent-route';
import { agentRoutes } from './agent-routes';
import { AgentTabIcon } from './agent-tab-icon';
import { skillPages } from './skill-pages';

const editFields: readonly (keyof AgentEditValues)[] = [
  'instructions',
  'customEnv',
  'customArgs',
  'mcpServer',
];
function draftConfirmation(): PageLeaveConfirmation {
  return { description: desktopMessages.t('confirmAgentDraftClose') };
}
const icons = new Map<string, ComponentType>();

function agentIcon(agentId: string): ComponentType {
  let icon = icons.get(agentId);
  if (!icon) {
    icon = () => createElement(AgentTabIcon, { agentId });
    icons.set(agentId, icon);
  }
  return icon;
}

function confirmAgentLeave({ agentId }: PageParams, services: IInstantiationService) {
  if (!agentId) {
    return undefined;
  }
  const service = getService(services, IAgentService);
  const editor = service.edit(agentId);
  const fields = editFields.filter((field) => editor?.[field].dirty);
  const memory = service.memory(agentId)?.dirty;
  if (!fields.length && !memory) {
    return undefined;
  }
  return {
    description: desktopMessages.t('confirmAgentLeave'),
    discard: () => {
      for (const field of fields) {
        service.discardEditDraft(agentId, field);
      }
      if (memory) {
        service.discardMemoryDocument(agentId);
      }
    },
  };
}

export const agentModule = {
  configureServices: configureAgentFeature,
  serviceIds: agentServiceIds,
  jobs: [
    ...agentJobs,
    [LifecyclePhase.Ready, AgentFeedbackJob],
  ] satisfies readonly JobContribution[],
  pages: [
    {
      id: agentRoutes.list,
      path: '/agents',
      title: '智能体',
      icon: Bot,
      navigation: { area: 'primary', order: 40 },
      component: AgentRoute,
      retain: (_params, services) => getService(services, IAgentService).openList('agents'),
    },
    {
      id: agentRoutes.draft,
      path: '/agents/new/:key/:step',
      title: '创建智能体',
      icon: Plus,
      ownerPageId: agentRoutes.list,
      component: AgentRoute,
      restoreParams: ({ key, step }, services) => ({
        key,
        step: key ? String(getService(services, IAgentService).restoreDraft(key).step) : step,
      }),
      retain: ({ key, step }, services) => {
        if (!key) {
          return undefined;
        }
        const service = getService(services, IAgentService);
        const model = service.restoreDraft(key);
        if (!model.createdAgentId && (step === '1' || (step === '2' && model.draft.provider))) {
          const target = step === '1' ? 1 : 2;
          if (target !== model.step) {
            service.updateDraft(key, { step: target });
          }
        }
        const provider = model.draft.provider;
        if (model.step === 2 && provider && provider !== 'scripted') {
          void service.loadProviderModels(provider);
        }
        return service.openList('skills');
      },
      canClose: ({ key }, services) =>
        !key || !getService(services, IAgentService).draft(key)?.creating,
      confirmClose: ({ key }, services) =>
        key && getService(services, IAgentService).draft(key)?.dirty
          ? draftConfirmation()
          : undefined,
      onCloseTab: ({ key }, services) => {
        const service = getService(services, IAgentService);
        if (key && service.draft(key)) {
          try {
            service.discardDraft(key);
          } catch {
            // The draft manager publishes the storage error.
          }
        }
      },
    },
    {
      id: agentRoutes.detail,
      path: '/agents/:agentId',
      title: '智能体详情',
      icon: Bot,
      ownerPageId: agentRoutes.list,
      component: AgentRoute,
      resolveTitle: ({ agentId }, services) =>
        agentId ? getService(services, IAgentService).agent(agentId)?.name : undefined,
      resolveIcon: ({ agentId }, services) =>
        agentId && getService(services, IAgentService).agent(agentId)
          ? agentIcon(agentId)
          : undefined,
      retain: ({ agentId }, services) => {
        if (!agentId) {
          return EmptyDispose;
        }
        const service = getService(services, IAgentService);
        const holds = new DisposableStore();
        holds.add(service.openAgent(agentId));
        holds.add(service.openChats(agentId));
        holds.add(service.openList('skills'));
        return holds;
      },
      confirmLeave: confirmAgentLeave,
    },
    {
      id: agentRoutes.newChat,
      path: '/agents/:agentId/chats/new',
      title: '新对话',
      icon: Bot,
      ownerPageId: agentRoutes.list,
      component: AgentChatRoute,
      retain: ({ agentId }, services) => {
        if (!agentId) {
          return undefined;
        }
        const service = getService(services, IAgentService),
          holds = new DisposableStore();
        holds.add(service.openAgent(agentId));
        holds.add(service.openChats(agentId));
        holds.add(service.openNewChat(agentId));
        return holds;
      },
    },
    {
      id: agentRoutes.chat,
      path: '/agents/:agentId/chats/:sessionId',
      title: '智能体对话',
      icon: Bot,
      ownerPageId: agentRoutes.list,
      component: AgentChatRoute,
      resolveTitle: ({ agentId, sessionId }, services) =>
        agentId && sessionId
          ? getService(services, IAgentService).chats(agentId).sessions.get(sessionId)?.title
          : undefined,
      retain: ({ agentId, sessionId }, services) => {
        if (!agentId || !sessionId) {
          return undefined;
        }
        const service = getService(services, IAgentService),
          holds = new DisposableStore();
        holds.add(service.openAgent(agentId));
        holds.add(service.openChat(agentId, sessionId));
        return holds;
      },
    },
    ...skillPages,
  ] satisfies readonly UIPageRegistration[],
};
