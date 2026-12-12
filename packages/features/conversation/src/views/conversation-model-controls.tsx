import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  ModelPicker,
  type ModelProviderId,
  type PermissionModeChoice,
  SessionSettingsBar,
} from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useMemo } from 'react';
import { IConversationService } from '../conversation/conversation.interface';
import { conversationMessages } from './conversation-i18n';

export const ConversationModelControls = observer(function ConversationModelControls() {
  const conversation = useService(IConversationService);
  const t = useTranslator(conversationMessages);
  const { model } = conversation;

  const providerOptions = useMemo(() => {
    const labelFor = (id: ModelProviderId) => {
      if (id === 'codex') {
        return t('providerCodex');
      }
      if (id === 'antigravity') {
        return t('providerAntigravity');
      }
      return t('providerClaude');
    };
    if (model.providers.length === 0) {
      return [{ id: model.provider, label: labelFor(model.provider), available: true }];
    }
    return model.providers.map((item) => ({
      id: item.provider,
      label: labelFor(item.provider),
      available: item.available,
    }));
  }, [model.provider, model.providers, t]);

  const modelOptions = useMemo(
    () =>
      model.models.map((item) => ({
        id: item.id,
        name: item.name,
        description: item.description,
      })),
    [model.models],
  );

  const reasoningOptions = useMemo(
    () =>
      (model.activeModel?.reasoningEfforts ?? []).map((item) => ({
        id: item.id,
        label: item.id,
      })),
    [model.activeModel],
  );

  const serviceTierOptions = useMemo(
    () =>
      (model.activeModel?.serviceTiers ?? []).map((item) => ({
        id: item.id,
        label: item.name || item.id,
      })),
    [model.activeModel],
  );

  const pickerLabels = useMemo(
    () => ({
      searchPlaceholder: t('searchModels'),
      noModels: t('noModels'),
      selectModel: t('selectModel'),
    }),
    [t],
  );

  const settingsLabels = useMemo(
    () => ({
      reasoningEffort: t('reasoningEffort'),
      serviceTier: t('serviceTier'),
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

  return (
    <div className="flex flex-wrap items-center gap-1">
      <ModelPicker
        provider={model.provider}
        modelId={model.settings.model}
        providers={providerOptions}
        models={modelOptions}
        labels={pickerLabels}
        onSelectProvider={handleSelectProvider}
        onSelectModel={handleSelectModel}
      />
      <SessionSettingsBar
        reasoningEffort={model.settings.reasoningEffort}
        reasoningOptions={reasoningOptions}
        serviceTier={model.settings.serviceTier}
        serviceTierOptions={serviceTierOptions}
        permissionMode={model.settings.permissionMode}
        labels={settingsLabels}
        onChangeReasoningEffort={handleEffort}
        onChangeServiceTier={handleTier}
        onChangePermissionMode={handlePermission}
      />
    </div>
  );
});
