import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { type CommandOption, conversationPermissionOptions } from '@batonai/ui/components';
import { useMemo, useState } from 'react';
import {
  type AgentExecutionChange,
  type AgentExecutionField as Field,
  IAgentService,
} from '../../agent/agent.interface';
import { type AgentMessageKey, agentMessages } from '../i18n';
import { providers } from './agent-presentation';

const labelKeys: Record<Field, AgentMessageKey> = {
  provider: 'provider',
  model: 'model',
  reasoningEffort: 'reasoningEffort',
  serviceTier: 'serviceTier',
  permissionMode: 'permissionMode',
};
const permissionKeys = new Map<string, { label: AgentMessageKey; description: AgentMessageKey }>([
  ['default', { label: 'permissionDefaultLabel', description: 'permissionDefaultDescription' }],
  ['auto', { label: 'permissionAutoLabel', description: 'permissionAutoDescription' }],
  [
    'full_access',
    { label: 'permissionFullAccessLabel', description: 'permissionFullAccessDescription' },
  ],
]);
const defaultValue = '$default';

export function useAgentExecutionField(
  field: Field,
  appearance: 'settings' | 'property' | 'create',
  agentId?: string,
  draftKey?: string,
) {
  const t = useTranslator(agentMessages);
  const service = useService(IAgentService);
  const agent = agentId ? service.agent(agentId) : undefined;
  const update = agentId ? service.edit(agentId)?.autosave.input : undefined;
  const draft = draftKey ? service.draft(draftKey)?.draft : undefined;
  const provider = draft?.provider ?? update?.provider ?? agent?.provider;
  const input = draft?.input ?? update;
  const modelId = input?.model ?? agent?.model;
  const modelProvider = provider === 'scripted' ? undefined : provider;
  const models = modelProvider ? service.providers.models.get(modelProvider) : undefined;
  const model = models?.find(({ id, isDefault }) => (modelId ? id === modelId : isDefault));
  const load = modelProvider ? service.providers.modelLoads.get(modelProvider) : undefined;
  const catalog = service.providers.providers;
  const readOnly = Boolean(agent?.archivedAt);
  const [open, setOpen] = useState(false);
  const retry = usePersistCallback(() => {
    if (modelProvider) {
      void service.loadProviderModels(modelProvider);
    }
  });
  const changeOpen = usePersistCallback((next: boolean) => {
    setOpen(next);
    if (next && field === 'model') {
      retry();
    }
  });
  const options = useMemo<readonly CommandOption[]>(() => {
    switch (field) {
      case 'provider':
        return catalog.map(({ provider, available }) => {
          const { label, icon: Icon } = providers[provider];
          return { value: provider, label, icon: <Icon size={16} />, disabled: !available };
        });
      case 'model':
        return [
          { value: defaultValue, label: t('defaultModel') },
          ...(models ?? []).map(({ id, name }) => ({ value: id, label: name || id })),
        ];
      case 'reasoningEffort':
        return !model?.reasoningEfforts.length
          ? []
          : [
              { value: defaultValue, label: t('defaultOption') },
              ...(model?.reasoningEfforts ?? []).map(({ id, description }) => ({
                value: id,
                label: id,
                description,
              })),
            ];
      case 'serviceTier':
        return !model?.serviceTiers.length
          ? []
          : [
              { value: defaultValue, label: t('defaultOption') },
              ...(model?.serviceTiers ?? []).map(({ id, name, description }) => ({
                value: id,
                label: name || id,
                description,
              })),
            ];
      case 'permissionMode':
        return conversationPermissionOptions.map((option) => {
          const keys = permissionKeys.get(option.value);
          return keys
            ? { ...option, label: t(keys.label), description: t(keys.description) }
            : option;
        });
    }
  }, [field, catalog, models, model, t]);
  const select = usePersistCallback((value: string) => {
    let change: AgentExecutionChange;
    if (field === 'provider') {
      const selected = catalog.find(({ provider, available }) => provider === value && available);
      if (!selected) {
        return;
      }
      change = ['provider', selected.provider];
    } else {
      change = [field, value === defaultValue ? '' : value];
    }
    if (draftKey) {
      service.updateExecution({ draftKey }, change);
    } else if (agentId) {
      service.updateExecution({ agentId }, change, appearance === 'property');
    }
    changeOpen(false);
  });
  const value = field === 'provider' ? provider : (input?.[field] ?? agent?.[field]);
  const selected = value || (field === 'permissionMode' ? 'full_access' : defaultValue);
  const label = t(labelKeys[field]);
  const currentProvider = providers[provider ?? 'scripted'];
  const current =
    options.find((option) => option.value === selected)?.label ||
    (field === 'provider' ? currentProvider.label : value) ||
    '—';
  const Icon = field === 'provider' ? currentProvider.icon : undefined;
  if (!options.length) {
    return undefined;
  }
  return {
    label,
    current,
    Icon,
    selected,
    open,
    readOnly,
    options,
    changeOpen,
    select,
    retry,
    loadStatus: load?.status,
    errorMessage: load?.error?.message,
  };
}
