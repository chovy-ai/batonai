import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  ModelPicker,
  type ModelProviderId,
  type PermissionModeChoice,
} from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useMemo, useState } from 'react';
import { IConversationService } from '../conversation/conversation.interface';
import { conversationMessages } from './conversation-i18n';

interface FavoriteModelRef {
  readonly provider: ModelProviderId;
  readonly modelId: string;
}

export interface ConversationModelControlsProps {
  readonly favoriteModels?: readonly FavoriteModelRef[];
  readonly onToggleFavoriteModel?: (provider: ModelProviderId, modelId: string) => void;
}

const FAVORITE_MODELS_KEY = 'batonai:conversation-favorite-models:v1';

function readLocalFavorites(): readonly FavoriteModelRef[] {
  try {
    const raw =
      typeof window !== 'undefined' ? window.localStorage?.getItem(FAVORITE_MODELS_KEY) : null;
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.filter(
      (item): item is FavoriteModelRef =>
        Boolean(item) &&
        typeof item === 'object' &&
        (item.provider === 'claude' ||
          item.provider === 'codex' ||
          item.provider === 'antigravity') &&
        typeof item.modelId === 'string',
    );
  } catch {
    return [];
  }
}

function writeLocalFavorites(next: readonly FavoriteModelRef[]): void {
  try {
    if (typeof window !== 'undefined') {
      window.localStorage?.setItem(FAVORITE_MODELS_KEY, JSON.stringify(next));
    }
  } catch {
    // Ignore storage errors in restricted environments.
  }
}

export const ConversationModelControls = observer(function ConversationModelControls({
  favoriteModels,
  onToggleFavoriteModel,
}: ConversationModelControlsProps) {
  const conversation = useService(IConversationService);
  const t = useTranslator(conversationMessages);
  const { model } = conversation;
  const [localFavorites, setLocalFavorites] =
    useState<readonly FavoriteModelRef[]>(readLocalFavorites);
  const activeFavorites = favoriteModels ?? localFavorites;

  const providerOptions = useMemo(() => {
    const labelFor = (id: ModelProviderId) =>
      id === 'codex'
        ? t('providerCodex')
        : id === 'antigravity'
          ? t('providerAntigravity')
          : t('providerClaude');
    if (model.providers.length === 0) {
      return [{ id: model.provider, label: labelFor(model.provider), available: true }];
    }
    return model.providers.map((item) => ({
      id: item.provider,
      label: labelFor(item.provider),
      available: item.available,
      reason: item.reason,
    }));
  }, [model.provider, model.providers, t]);

  const modelOptions = useMemo(
    () =>
      model.models.map((item) => ({
        id: item.id,
        name: item.name,
        provider: model.provider,
        description: item.description,
        isDefault: item.isDefault,
      })),
    [model.models, model.provider],
  );

  const reasoningOptions = useMemo(
    () =>
      (model.activeModel?.reasoningEfforts ?? []).map((item) => ({
        id: item.id,
        label: item.id,
        description: item.description,
        isDefault: item.id === model.activeModel?.defaultReasoningEffort,
      })),
    [model.activeModel],
  );

  const serviceTierOptions = useMemo(
    () =>
      (model.activeModel?.serviceTiers ?? []).map((item) => ({
        id: item.id,
        label: item.name || item.id,
        description: item.description,
      })),
    [model.activeModel],
  );

  const pickerLabels = useMemo(
    () => ({
      searchPlaceholder: t('searchModels'),
      noModels: t('noModels'),
      selectModel: t('selectModel'),
      reasoningEffort: t('reasoningEffort'),
      serviceTier: t('serviceTier'),
    }),
    [t],
  );

  const permissionLabels = useMemo(
    () => ({
      permissionMode: t('permissionMode'),
      permissionDefault: t('permissionDefault'),
      permissionAuto: t('permissionAuto'),
      permissionFullAccess: t('permissionFullAccess'),
    }),
    [t],
  );

  const handleSelectProvider = usePersistCallback((provider: ModelProviderId) => {
    void conversation.setProvider(provider);
  });
  const handleSelectModel = usePersistCallback((modelId: string) => {
    void conversation.setModel(modelId);
  });
  const handleEffort = usePersistCallback((effort: string) => {
    void conversation.setReasoningEffort(effort);
  });
  const handleTier = usePersistCallback((tier: string) => {
    void conversation.setServiceTier(tier);
  });
  const handlePermission = usePersistCallback((mode: PermissionModeChoice) => {
    void conversation.setPermissionMode(mode);
  });
  const handleToggleFavorite = usePersistCallback((provider: ModelProviderId, modelId: string) => {
    if (onToggleFavoriteModel) {
      onToggleFavoriteModel(provider, modelId);
      return;
    }
    setLocalFavorites((prev) => {
      const exists = prev.some((item) => item.provider === provider && item.modelId === modelId);
      const next = exists
        ? prev.filter((item) => !(item.provider === provider && item.modelId === modelId))
        : [...prev, { provider, modelId }];
      writeLocalFavorites(next);
      return next;
    });
  });

  return (
    <ModelPicker
      provider={model.provider}
      modelId={model.settings.model}
      providers={providerOptions}
      models={modelOptions}
      favoriteModels={activeFavorites}
      reasoningEffort={model.settings.reasoningEffort}
      reasoningOptions={reasoningOptions}
      serviceTier={model.settings.serviceTier}
      serviceTierOptions={serviceTierOptions}
      permissionMode={model.settings.permissionMode}
      permissionLabels={permissionLabels}
      labels={pickerLabels}
      onSelectProvider={handleSelectProvider}
      onSelectModel={handleSelectModel}
      onToggleFavorite={handleToggleFavorite}
      onChangeReasoningEffort={handleEffort}
      onChangeServiceTier={handleTier}
      onChangePermissionMode={handlePermission}
    />
  );
});
