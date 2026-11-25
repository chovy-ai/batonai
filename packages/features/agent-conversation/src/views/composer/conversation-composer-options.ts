import { usePersistCallback } from '@batonai/ui';
import {
  type ComposerModelOption,
  type ComposerModelValue,
  type ConversationComposerProps,
  conversationPermissionOptions,
  conversationProviderIcons,
} from '@batonai/ui/components';
import { useMemo } from 'react';
import type {
  IAgentConversationService,
  IProviderCatalogModel,
} from '../../agent-conversation/agent-conversation.interface';
import { providerLabels } from '../conversation-presentation';

type Provider = keyof typeof providerLabels;
type ProviderModel = NonNullable<ReturnType<IProviderCatalogModel['models']['get']>>[number];
const defaultTier = { value: 'default-tier', label: '默认档位' };
const effortLabels: Record<string, string> = {
  minimal: 'Minimal',
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  xhigh: 'Extra High',
  max: 'Max',
};

function isProvider(value: string): value is Provider {
  return value === 'claude' || value === 'codex';
}

function modelOption(model: ProviderModel): ComposerModelOption {
  return {
    id: model.id,
    label: model.name || model.id,
    efforts: model.reasoningEfforts.map(({ id }) => ({ value: id, label: effortLabels[id] ?? id })),
    defaultEffort: model.defaultReasoningEffort,
  };
}

function modelOptions(
  models: readonly ProviderModel[] | undefined,
  configuredModel: string,
  disabled: boolean,
): ComposerModelOption[] {
  const recommended = models?.find(({ isDefault }) => isDefault);
  const options: ComposerModelOption[] = [
    {
      ...(recommended && modelOption(recommended)),
      id: '',
      label: '默认模型',
      shortLabel: recommended?.name || recommended?.id,
      disabled,
    },
    ...(models?.map(modelOption) ?? []),
  ];
  if (configuredModel && !options.some(({ id }) => id === configuredModel)) {
    options.push({ id: configuredModel, label: configuredModel });
  }
  return options;
}

export function useConversationComposerOptions(service: IAgentConversationService, id: string) {
  const draft = service.draft(id);
  const conversation = service.conversation(id);
  const provider = draft?.provider ?? conversation?.summary?.provider;
  const providers = service.providers.providers;
  // Read observable map entries during render so either provider's catalog can refresh the picker.
  const claudeModels = service.providers.models.get('claude');
  const codexModels = service.providers.models.get('codex');
  const models = provider === 'claude' ? claudeModels : codexModels;
  const { settings, savingPermission } = service.composer(id);
  const permissionBlocked =
    savingPermission ||
    conversation?.summary?.status === 'running' ||
    Boolean(conversation?.queue.prioritySubmissionId);
  const selectedModel = settings.model
    ? models?.find(({ id }) => id === settings.model)
    : models?.find(({ isDefault }) => isDefault);
  const modelError = provider ? service.providers.modelErrors.get(provider) : undefined;
  const browseProvider = usePersistCallback((value: string) => {
    if (
      isProvider(value) &&
      (value === provider || providers.some((agent) => agent.provider === value && agent.available))
    ) {
      service.loadModels(value);
    }
  });
  const retryModels = usePersistCallback(() => {
    if (provider) {
      service.loadModels(provider);
    }
  });
  const changeModel = usePersistCallback(({ providerId, modelId, effort }: ComposerModelValue) => {
    if (isProvider(providerId)) {
      service.selectModel(id, providerId, modelId, effort ?? '');
    }
  });
  const changeTier = usePersistCallback((value: string) =>
    service.setSettings(id, { serviceTier: value === defaultTier.value ? '' : value }),
  );
  const changePermission = usePersistCallback((value: string) => {
    if (value === 'default' || value === 'auto' || value === 'full_access') {
      service.setSettings(id, { permissionMode: value });
    }
  });

  const isDraft = Boolean(draft);
  const providersReady = service.providers.providersStatus === 'ready';
  const serviceTier = useMemo<ConversationComposerProps['serviceTier']>(
    () =>
      selectedModel?.serviceTiers.length
        ? {
            value: settings.serviceTier || defaultTier.value,
            options: [
              defaultTier,
              ...selectedModel.serviceTiers.map(({ id, name }) => ({
                value: id,
                label: name || id,
              })),
            ],
            onValueChange: changeTier,
          }
        : undefined,
    [selectedModel, settings.serviceTier],
  );
  const permission = useMemo<ConversationComposerProps['permission']>(
    () => ({
      value: settings.permissionMode,
      options: conversationPermissionOptions,
      onValueChange: changePermission,
      disabled: permissionBlocked,
    }),
    [permissionBlocked, settings.permissionMode],
  );
  const model = useMemo<ConversationComposerProps['model']>(() => {
    if (!provider) {
      return undefined;
    }
    const targets = isDraft
      ? [
          ...new Set([
            provider,
            ...providers.filter(({ available }) => available).map((agent) => agent.provider),
          ]),
        ]
      : [provider];
    return {
      value: {
        providerId: provider,
        modelId: settings.model,
        effort: settings.reasoningEffort || undefined,
      },
      providers: targets.map((target) => ({
        id: target,
        label: providerLabels[target],
        icon: conversationProviderIcons[target],
        models: modelOptions(
          target === 'claude' ? claudeModels : codexModels,
          target === provider ? settings.model : '',
          isDraft &&
            providersReady &&
            !providers.some((agent) => agent.provider === target && agent.available),
        ),
      })),
      serviceTier,
      permissionMode: permission,
      onBrowseProvider: browseProvider,
      onValueChange: changeModel,
      disabled: savingPermission,
    };
  }, [
    providers,
    providersReady,
    claudeModels,
    codexModels,
    isDraft,
    permission,
    provider,
    savingPermission,
    serviceTier,
    settings.model,
    settings.reasoningEffort,
  ]);
  const providerName = provider ? providerLabels[provider] : undefined;
  return { model, permission, serviceTier, modelError, retryModels, providerName };
}
