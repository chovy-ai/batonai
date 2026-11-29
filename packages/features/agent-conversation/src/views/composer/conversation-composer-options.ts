import { usePersistCallback, useTranslator } from '@batonai/ui';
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
import { conversationMessages } from '../i18n';

type Provider = keyof typeof providerLabels;
type ProviderModel = NonNullable<ReturnType<IProviderCatalogModel['models']['get']>>[number];
type Translator = ReturnType<typeof useTranslator<(typeof conversationMessages.keys)[number]>>;
const defaultTierValue = 'default-tier';
const effortLabelKeys: Record<string, (typeof conversationMessages.keys)[number]> = {
  minimal: 'effortMinimal',
  low: 'effortLow',
  medium: 'effortMedium',
  high: 'effortHigh',
  xhigh: 'effortXhigh',
  max: 'effortMax',
};

export function resolveComposerSubmitStatus(
  pending: boolean,
  canSend: boolean,
): ConversationComposerProps['submitAction']['status'] {
  return pending ? 'pending' : canSend ? 'ready' : 'disabled';
}

function isProvider(value: string): value is Provider {
  return value === 'claude' || value === 'codex' || value === 'antigravity';
}

function modelOption(model: ProviderModel, t: Translator): ComposerModelOption {
  return {
    id: model.id,
    label: model.name || model.id,
    efforts: model.reasoningEfforts.map(({ id }) => {
      const key = effortLabelKeys[id];
      return { value: id, label: key ? t(key) : id };
    }),
    defaultEffort: model.defaultReasoningEffort,
  };
}

function modelOptions(
  models: readonly ProviderModel[] | undefined,
  configuredModel: string,
  disabled: boolean,
  t: Translator,
): ComposerModelOption[] {
  const recommended = models?.find(({ isDefault }) => isDefault);
  const options: ComposerModelOption[] = [
    {
      ...(recommended && modelOption(recommended, t)),
      id: '',
      label: t('defaultModel'),
      shortLabel: recommended?.name || recommended?.id,
      disabled,
    },
    ...(models?.map((entry) => modelOption(entry, t)) ?? []),
  ];
  if (configuredModel && !options.some(({ id }) => id === configuredModel)) {
    options.push({ id: configuredModel, label: configuredModel });
  }
  return options;
}

export function useConversationComposerOptions(service: IAgentConversationService, id: string) {
  const t = useTranslator(conversationMessages);
  const draft = service.draft(id);
  const conversation = service.conversation(id);
  const provider = draft?.provider ?? conversation?.summary?.provider;
  const providers = service.providers.providers;
  // Read observable map entries during render so any provider's catalog can refresh the picker.
  const claudeModels = service.providers.models.get('claude');
  const codexModels = service.providers.models.get('codex');
  const antigravityModels = service.providers.models.get('antigravity');
  const models =
    provider === 'claude'
      ? claudeModels
      : provider === 'antigravity'
        ? antigravityModels
        : codexModels;
  const { settings, savingPermission } = service.composer(id);
  const permissionBlocked =
    savingPermission ||
    conversation?.summary?.status === 'running' ||
    Boolean(service.session(id)?.queue.prioritySubmissionId);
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
    service.setSettings(id, { serviceTier: value === defaultTierValue ? '' : value }),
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
            value: settings.serviceTier || defaultTierValue,
            options: [
              { value: defaultTierValue, label: t('defaultTier') },
              ...selectedModel.serviceTiers.map(({ id, name }) => ({
                value: id,
                label: name || id,
              })),
            ],
            onValueChange: changeTier,
          }
        : undefined,
    [selectedModel, settings.serviceTier, t],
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
          target === 'claude'
            ? claudeModels
            : target === 'antigravity'
              ? antigravityModels
              : codexModels,
          target === provider ? settings.model : '',
          isDraft &&
            providersReady &&
            !providers.some((agent) => agent.provider === target && agent.available),
          t,
        ),
      })),
      serviceTier,
      permissionMode: permission,
      providerLocked: !isDraft,
      onBrowseProvider: browseProvider,
      onValueChange: changeModel,
      disabled: savingPermission,
    };
  }, [
    providers,
    providersReady,
    claudeModels,
    codexModels,
    antigravityModels,
    isDraft,
    permission,
    provider,
    savingPermission,
    serviceTier,
    settings.model,
    settings.reasoningEffort,
    t,
  ]);
  const providerName = provider ? providerLabels[provider] : undefined;
  return { model, permission, serviceTier, modelError, retryModels, providerName };
}

export function resolveComposerSubmitLabel(
  draft: { readonly conversationId?: string; readonly uncertain?: boolean } | undefined,
  t: typeof conversationMessages.t,
): string {
  if (draft?.conversationId) {
    return t('retrySync');
  }
  return draft?.uncertain ? t('verifyAndContinueSend') : t('send');
}

export function resolveComposerPlaceholder(
  readOnly: boolean,
  hasDraft: boolean,
  t: typeof conversationMessages.t,
): string {
  if (readOnly) {
    return t('composerReadOnlyPlaceholder');
  }
  return hasDraft ? t('composerDraftPlaceholder') : t('composerContinuePlaceholder');
}

export function resolveComposerSecondaryAction(
  running: boolean,
  editing: boolean,
  showSteer: boolean,
  sendingAction: ConversationComposerProps['submitAction'],
  queueAction: ConversationComposerProps['secondaryAction'],
): ConversationComposerProps['secondaryAction'] {
  if (running && editing) {
    return sendingAction;
  }
  return showSteer ? queueAction : undefined;
}
