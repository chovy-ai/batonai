import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  formatEffortLabel,
  ModelPicker,
  type ModelProviderId,
  type PermissionModeChoice,
} from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useMemo } from 'react';
import { IConversationService } from '../conversation/contract/conversation.interface';
import { conversationMessages } from './conversation-i18n';

interface FavoriteModelRef {
  readonly provider: ModelProviderId;
  readonly modelId: string;
}

export interface ConversationModelControlsProps {
  readonly favoriteModels?: readonly FavoriteModelRef[];
  readonly onToggleFavoriteModel?: (provider: ModelProviderId, modelId: string) => void;
}

export const ConversationModelControls = observer(function ConversationModelControls({
  favoriteModels,
  onToggleFavoriteModel,
}: ConversationModelControlsProps) {
  const conversation = useService(IConversationService);
  const t = useTranslator(conversationMessages);
  const { model } = conversation;
  const activeFavorites = favoriteModels ?? model.favoriteModels;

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
        label: formatEffortLabel(item.id),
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
    conversation.toggleFavoriteModel(provider, modelId);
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
