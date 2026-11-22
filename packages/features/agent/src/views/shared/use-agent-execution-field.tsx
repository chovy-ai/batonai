import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import { type CommandOption, conversationPermissionOptions } from '@batonai/ui/components';
import { useMemo, useState } from 'react';
import {
  type AgentExecutionChange,
  type AgentExecutionField as Field,
  IAgentService,
} from '../../agent/agent.interface';
import { providers } from './agent-presentation';

const labels = {
  provider: 'Provider',
  model: '模型',
  reasoningEffort: '推理强度',
  serviceTier: '速度',
  permissionMode: '权限',
};
const defaultValue = '$default';

export function useAgentExecutionField(
  field: Field,
  appearance: 'settings' | 'property' | 'create',
  agentId?: string,
  draftKey?: string,
) {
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
          { value: defaultValue, label: '默认模型' },
          ...(models ?? []).map(({ id, name }) => ({ value: id, label: name || id })),
        ];
      case 'reasoningEffort':
        return !model?.reasoningEfforts.length
          ? []
          : [
              { value: defaultValue, label: '默认' },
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
              { value: defaultValue, label: '默认' },
              ...(model?.serviceTiers ?? []).map(({ id, name, description }) => ({
                value: id,
                label: name || id,
                description,
              })),
            ];
      case 'permissionMode':
        return conversationPermissionOptions;
    }
  }, [field, catalog, models, model]);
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
  const selected = value || (field === 'permissionMode' ? 'default' : defaultValue);
  const label = labels[field];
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
