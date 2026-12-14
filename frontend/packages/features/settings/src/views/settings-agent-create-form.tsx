import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Button, Input, Textarea } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { type ChangeEvent, type MouseEvent, useId, useState } from 'react';
import { type AgentProvider, ISettingsService } from '../settings/contract/settings.interface';
import { settingsMessages } from './settings-i18n';

const PROVIDER_OPTIONS: readonly AgentProvider[] = ['claude', 'codex', 'antigravity'];

export interface SettingsAgentCreateFormProps {
  readonly onClose: () => void;
}

export const SettingsAgentCreateForm = observer(function SettingsAgentCreateForm({
  onClose,
}: SettingsAgentCreateFormProps) {
  const settings = useService(ISettingsService);
  const t = useTranslator(settingsMessages);
  const fieldPrefix = useId();

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [provider, setProvider] = useState<AgentProvider>('codex');
  const [model, setModel] = useState('');
  const [instructions, setInstructions] = useState('');

  const handleNameChange = usePersistCallback((event: ChangeEvent<HTMLInputElement>) => {
    setName(event.target.value);
  });
  const handleDescriptionChange = usePersistCallback((event: ChangeEvent<HTMLInputElement>) => {
    setDescription(event.target.value);
  });
  const handleModelChange = usePersistCallback((event: ChangeEvent<HTMLInputElement>) => {
    setModel(event.target.value);
  });
  const handleInstructionsChange = usePersistCallback((event: ChangeEvent<HTMLTextAreaElement>) => {
    setInstructions(event.target.value);
  });
  const handleSelectProvider = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const next = event.currentTarget.dataset.provider as AgentProvider | undefined;
    if (next) {
      setProvider(next);
    }
  });
  const handleCreate = usePersistCallback(() => {
    if (!name.trim()) {
      return;
    }
    void settings
      .createAgent({
        name: name.trim(),
        description: description.trim(),
        provider,
        model: model.trim() || undefined,
        instructions,
      })
      .then((created) => {
        if (created) {
          onClose();
        }
      });
  });

  const nameId = `${fieldPrefix}-name`;
  const descId = `${fieldPrefix}-desc`;
  const modelId = `${fieldPrefix}-model`;
  const instId = `${fieldPrefix}-inst`;

  return (
    <div className="flex flex-col gap-3 border-b border-border/60 p-4">
      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-1 text-xs">
          <label htmlFor={nameId} className="text-muted-foreground">
            {t('agentsName')}
          </label>
          <Input id={nameId} value={name} onChange={handleNameChange} />
        </div>
        <div className="flex flex-col gap-1 text-xs">
          <span className="text-muted-foreground">{t('agentsProvider')}</span>
          <div className="flex items-center gap-1">
            {PROVIDER_OPTIONS.map((item) => (
              <Button
                key={item}
                size="xs"
                variant={provider === item ? 'default' : 'outline'}
                data-provider={item}
                onClick={handleSelectProvider}
              >
                {item}
              </Button>
            ))}
          </div>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-1 text-xs">
          <label htmlFor={descId} className="text-muted-foreground">
            {t('agentsDescription')}
          </label>
          <Input id={descId} value={description} onChange={handleDescriptionChange} />
        </div>
        <div className="flex flex-col gap-1 text-xs">
          <label htmlFor={modelId} className="text-muted-foreground">
            {t('agentsModel')}
          </label>
          <Input id={modelId} value={model} onChange={handleModelChange} />
        </div>
      </div>
      <div className="flex flex-col gap-1 text-xs">
        <label htmlFor={instId} className="text-muted-foreground">
          {t('agentsInstructionsLabel')}
        </label>
        <Textarea id={instId} rows={4} value={instructions} onChange={handleInstructionsChange} />
      </div>
      <div className="flex justify-end gap-2">
        <Button size="xs" variant="outline" onClick={onClose}>
          {t('cancel')}
        </Button>
        <Button
          size="xs"
          disabled={settings.model.agentsMutating || !name.trim()}
          onClick={handleCreate}
        >
          {t('agentsCreate')}
        </Button>
      </div>
    </div>
  );
});
