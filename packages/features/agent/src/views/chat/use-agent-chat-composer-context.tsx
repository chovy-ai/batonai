import { useService } from '@batonai/bedrock/di/react';
import { useTranslator } from '@batonai/ui';
import {
  type ConversationComposerProps,
  conversationPermissionOptions,
} from '@batonai/ui/components';
import { useMemo } from 'react';
import { IAgentService } from '../../agent/agent.interface';
import { agentMessages } from '../i18n';
import { providers } from '../shared/agent-presentation';

const readOnly = () => {};

export function useAgentChatComposerContext(agentId: string, sessionId?: string) {
  const t = useTranslator(agentMessages);
  const service = useService(IAgentService);
  const agent = service.agent(agentId);
  const session = sessionId ? service.chats(agentId).sessions.get(sessionId) : undefined;
  const provider = sessionId ? session?.provider : agent?.provider;
  const modelId = (sessionId ? session?.settings.model : agent?.model) ?? '';
  const effort =
    (sessionId ? session?.settings.reasoningEffort : agent?.reasoningEffort) || undefined;
  const mode = sessionId ? session?.settings.permissionMode : agent?.permissionMode;
  const models =
    provider && provider !== 'scripted' ? service.providers.models.get(provider) : undefined;
  const modelName = models?.find((model) =>
    modelId ? model.id === modelId : model.isDefault,
  )?.name;
  return useMemo<Pick<ConversationComposerProps, 'model' | 'permission'>>(() => {
    if (!provider) {
      return {};
    }
    const { label, icon: Icon } = providers[provider];
    return {
      model: {
        providers: [
          {
            id: provider,
            label,
            icon: <Icon size={16} aria-hidden="true" />,
            models: [
              {
                id: modelId,
                label: modelName || modelId || t('defaultModel'),
                efforts: effort ? [{ value: effort, label: effort }] : undefined,
              },
            ],
          },
        ],
        value: { providerId: provider, modelId, effort },
        onValueChange: readOnly,
        disabled: true,
      },
      permission:
        mode && conversationPermissionOptions.some(({ value }) => value === mode)
          ? {
              value: mode,
              options: conversationPermissionOptions,
              onValueChange: readOnly,
              disabled: true,
            }
          : undefined,
    };
  }, [provider, modelId, modelName, effort, mode, t]);
}
