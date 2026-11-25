import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Button, Input, Textarea } from '@batonai/ui/components';
import { Pencil, Plus } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { type ChangeEvent, useMemo, useState } from 'react';
import { type ConversationStarter, IAgentService } from '../../agent/agent.interface';
import { agentMessages } from '../i18n';
import { getDefaultStarters } from './conversation-starters';

interface AgentStartersEditorProps {
  agentId?: string;
  draftKey?: string;
  readOnly?: boolean;
  onDirtyChange?: (dirty: boolean) => void;
}

interface StarterField extends ConversationStarter {
  readonly key: string;
}
function starterField(starter: ConversationStarter = { label: '', prompt: '' }): StarterField {
  return { ...starter, key: crypto.randomUUID() };
}

export const AgentStartersEditor = observer(function AgentStartersEditor({
  agentId,
  draftKey,
  readOnly,
  onDirtyChange,
}: AgentStartersEditorProps) {
  const t = useTranslator(agentMessages);
  const service = useService(IAgentService);
  const draft = draftKey ? service.draft(draftKey) : undefined;
  const edit = agentId ? service.edit(agentId) : undefined;
  const starters =
    draft?.draft.input.conversationStarters ??
    edit?.autosave.input.conversationStarters ??
    (agentId ? service.agent(agentId)?.conversationStarters : undefined);
  const [fields, setFields] = useState<readonly StarterField[]>();
  const error = draft?.errors.conversationStarters ?? edit?.autosave.errors.conversationStarters;
  const start = usePersistCallback(() => {
    setFields(starters?.length ? starters.map(starterField) : [starterField()]);
    onDirtyChange?.(true);
  });
  const add = usePersistCallback(() =>
    setFields((current) => [...(current ?? []), starterField()]),
  );
  const remove = usePersistCallback((event: React.MouseEvent<HTMLButtonElement>) => {
    const key = event.currentTarget.dataset.starter;
    setFields((current) => current?.filter((field) => field.key !== key));
  });
  const change = usePersistCallback(
    (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      const { value, dataset, name } = event.currentTarget;
      setFields((current) =>
        current?.map((field) =>
          field.key === dataset.starter ? { ...field, [name]: value } : field,
        ),
      );
    },
  );
  const finish = usePersistCallback(() => {
    if (!fields) {
      return;
    }
    const next = fields.map(({ label, prompt }) => ({ label, prompt }));
    if (draftKey) {
      service.updateDraft(draftKey, { input: { conversationStarters: next } });
    } else if (agentId) {
      service.update(agentId, { conversationStarters: next });
    }
    setFields(undefined);
    onDirtyChange?.(false);
  });
  const invalid = fields?.some(({ label, prompt }) => !label.trim() || !prompt.trim());
  const defaultStarters = useMemo(() => getDefaultStarters(t), [t]);
  const display = readOnly && !starters?.length ? defaultStarters : starters;

  if (!fields || readOnly) {
    return (
      <div className="grid w-full gap-2 sm:w-104">
        {display?.length ? (
          <ul className="divide-y divide-border rounded-md border border-border">
            {display.map(({ label, prompt }, index) => (
              <li key={`${index}-${label}`} className="flex items-start justify-between gap-2 p-2">
                <div className="min-w-0">
                  <p className="truncate text-label font-medium">{label}</p>
                  <p className="line-clamp-2 text-caption text-muted-foreground">{prompt}</p>
                </div>
                {!readOnly && index === 0 && (
                  <Button
                    size="icon-xs"
                    variant="ghost"
                    aria-label={t('editStartersAria')}
                    onClick={start}
                  >
                    <Pencil />
                  </Button>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <div className="flex items-center justify-between gap-2">
            <p className="text-caption text-muted-foreground">{t('usingDefaultStarters')}</p>
            <Button size="xs" variant="outline" onClick={start}>
              <Plus />
              {t('customize')}
            </Button>
          </div>
        )}
        {error && (
          <p role="alert" className="text-caption text-destructive">
            {error}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="grid w-full gap-2 sm:w-104">
      {fields.map(({ key, label, prompt }, index) => (
        <div key={key} className="grid gap-2 rounded-lg border border-border p-2.5">
          <Input
            aria-label={t('starterTitleAria', { index: index + 1 })}
            placeholder={t('starterTitlePlaceholder')}
            name="label"
            data-starter={key}
            value={label}
            onChange={change}
            maxLength={80}
          />
          <Textarea
            aria-label={t('starterPromptAria', { index: index + 1 })}
            placeholder={t('starterPromptPlaceholder')}
            name="prompt"
            data-starter={key}
            value={prompt}
            onChange={change}
            rows={2}
            maxLength={4000}
          />
          <div className="flex items-center justify-between">
            <Button size="xs" variant="destructive" data-starter={key} onClick={remove}>
              {t('remove')}
            </Button>
            <span className="text-caption text-muted-foreground">{`${prompt.length} / 4000`}</span>
          </div>
        </div>
      ))}
      <div className="flex items-center justify-between">
        <Button size="xs" variant="ghost" onClick={add} disabled={fields.length >= 3}>
          <Plus />
          {t('addStarter')}
        </Button>
        <Button size="xs" onClick={finish} disabled={invalid}>
          {t('done')}
        </Button>
      </div>
      {invalid && (
        <p role="status" className="text-caption text-destructive">
          {t('startersIncompleteHint')}
        </p>
      )}
    </div>
  );
});
