import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Button, Input, SettingsSection, Textarea, Tooltip } from '@batonai/ui/components';
import { Pencil, Plus, Trash } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { type ChangeEvent, type MouseEvent, useState } from 'react';
import { type ConversationStarter, IAgentService } from '../../agent/agent.interface';
import { agentMessages } from '../i18n';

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
    (agentId ? service.agent(agentId)?.conversationStarters : undefined) ??
    [];
  const [fields, setFields] = useState<readonly StarterField[]>();
  const error = draft?.errors.conversationStarters ?? edit?.autosave.errors.conversationStarters;
  const start = usePersistCallback(() => {
    setFields(starters.map(starterField));
    onDirtyChange?.(true);
  });
  const add = usePersistCallback(() => {
    setFields((current) => [...(current ?? starters.map(starterField)), starterField()]);
    onDirtyChange?.(true);
  });
  const persist = usePersistCallback((next: readonly ConversationStarter[]) => {
    if (draftKey) {
      service.updateDraft(draftKey, { input: { conversationStarters: next } });
    } else if (agentId) {
      service.update(agentId, { conversationStarters: next });
    }
  });
  const remove = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const index = Number(event.currentTarget.dataset.index);
    if (fields) {
      setFields(fields.filter((_, i) => i !== index));
    } else {
      persist(starters.filter((_, i) => i !== index));
    }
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
    persist(fields.map(({ label, prompt }) => ({ label, prompt })));
    setFields(undefined);
    onDirtyChange?.(false);
  });
  const cancel = usePersistCallback(() => {
    setFields(undefined);
    onDirtyChange?.(false);
  });
  const invalid = fields?.some(({ label, prompt }) => !label.trim() || !prompt.trim());
  const count = fields?.length ?? starters.length;
  return (
    <SettingsSection
      title={t('conversationStarters')}
      headingSize="compact"
      hint={t('starterCountHint', { count })}
      action={
        <div className="flex items-center gap-2.5">
          {!readOnly && (
            <Button variant="subtle" size="section-action-wide" onClick={add} disabled={count >= 3}>
              <Plus />
              {t('addStarter')}
            </Button>
          )}
        </div>
      }
    >
      {fields && !readOnly
        ? fields.map(({ key, label, prompt }, index) => (
            <div key={key} className="flex items-start gap-3 px-4 py-3">
              <span className="mt-1 flex size-5 shrink-0 items-center justify-center rounded-full bg-raised ring-shadow-control font-mono text-task-chip text-muted-foreground">
                {index + 1}
              </span>
              <div className="grid min-w-0 flex-1 gap-2">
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
              </div>
              <Button
                size="icon-sm"
                variant="ghost"
                data-index={index}
                onClick={remove}
                aria-label={t('deleteItemAria', { name: label })}
              >
                <Trash />
              </Button>
            </div>
          ))
        : starters.map(({ label, prompt }, index) => (
            <div
              key={`${index}-${label}`}
              className="flex min-h-13 items-center gap-3 pl-4.5 pr-3 py-1.75"
            >
              <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-raised ring-shadow-control font-mono text-task-chip font-semibold text-muted-foreground">
                {index + 1}
              </span>
              <div className="grid min-w-0 flex-1 gap-0.5">
                <p className="truncate text-task-body font-medium">{label}</p>
                <p className="relative -top-px truncate text-caption leading-4 text-muted-foreground">
                  {prompt}
                </p>
              </div>
              {!readOnly && (
                <div className="flex shrink-0 items-center gap-2">
                  <Tooltip content={t('editItemAria', { name: label })}>
                    <Button
                      size="icon-sm"
                      variant="subtle"
                      aria-label={t('editItemAria', { name: label })}
                      onClick={start}
                    >
                      <Pencil className="size-3.5" />
                    </Button>
                  </Tooltip>
                </div>
              )}
            </div>
          ))}
      {!count && (
        <p className="p-4 text-caption text-muted-foreground">{t('usingDefaultStarters')}</p>
      )}
      {fields && (
        <div className="flex items-center justify-end gap-2 px-4 py-2">
          <Button size="xs" variant="ghost" onClick={cancel}>
            {t('cancel')}
          </Button>
          <Button size="xs" onClick={finish} disabled={invalid}>
            {t('done')}
          </Button>
        </div>
      )}
      {(invalid || error) && (
        <p role="alert" className="px-4 py-2 text-caption text-destructive">
          {error ?? t('startersIncompleteHint')}
        </p>
      )}
    </SettingsSection>
  );
});
