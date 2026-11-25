import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Button, Input, SettingsRow, SettingsSection, Textarea } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { type ChangeEvent, useEffect, useId, useRef } from 'react';
import { IAgentService } from '../../agent/agent.interface';
import { agentMessages } from '../i18n';
import { AgentAvatar } from './agent-avatar';
import { AgentAvatarDialog } from './agent-avatar-dialog';
import { AgentStartersEditor } from './agent-starters-editor';

interface AgentProfileProps {
  agentId?: string;
  draftKey?: string;
  onStartersDirtyChange?: (dirty: boolean) => void;
}

export const AgentProfile = observer(function AgentProfile({
  agentId,
  draftKey,
  onStartersDirtyChange,
}: AgentProfileProps) {
  const t = useTranslator(agentMessages);
  const service = useService(IAgentService);
  const agent = agentId ? service.agent(agentId) : undefined;
  const edit = agentId ? service.edit(agentId)?.autosave : undefined;
  const draft = draftKey ? service.draft(draftKey) : undefined;
  const input = draft?.draft.input ?? edit?.input;
  const errors = draft?.errors ?? edit?.errors;
  const readOnly = Boolean(agent?.archivedAt);
  const nameRef = useRef<HTMLInputElement>(null);
  const nameId = useId();
  const descriptionId = useId();
  const name = input?.name ?? agent?.name ?? '';
  const description = input?.description ?? agent?.description ?? '';
  const nameError = errors?.name;
  const change = usePersistCallback(
    (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      const { name: field, value } = event.currentTarget;
      if (field !== 'name' && field !== 'description') {
        return;
      }
      if (draftKey) {
        service.updateDraft(draftKey, { input: { [field]: value } });
      } else if (agentId) {
        service.update(agentId, { [field]: value });
      }
    },
  );
  const retry = usePersistCallback(() => {
    if (agentId) {
      service.retryUpdate(agentId);
    }
  });
  useEffect(() => {
    if (draftKey && nameError) {
      nameRef.current?.focus();
    }
  }, [draftKey, nameError]);
  const avatar = <AgentAvatar agentId={agentId} draftKey={draftKey} size="profile" />;

  return (
    <SettingsSection
      title={draft ? t('identitySection') : t('profileSection')}
      headingSize="compact"
    >
      {edit?.error && (
        <p className="flex items-center gap-2 p-3 text-caption text-destructive" role="alert">
          {edit.error.message}
          <Button variant="link" size="xs" onClick={retry}>
            {t('retry')}
          </Button>
        </p>
      )}
      <SettingsRow label={t('avatar')}>
        {readOnly ? (
          avatar
        ) : (
          <AgentAvatarDialog
            agentId={agentId}
            draftKey={draftKey}
            trigger={
              <Button variant="ghost" size="icon-lg" aria-label={t('changeAvatar')}>
                {avatar}
              </Button>
            }
          />
        )}
      </SettingsRow>
      <SettingsRow label={t('name')} htmlFor={readOnly ? undefined : nameId} error={nameError}>
        <div className="w-full sm:w-104">
          {readOnly ? (
            <span className="text-label">{name}</span>
          ) : (
            <Input
              id={nameId}
              ref={nameRef}
              name="name"
              value={name}
              onChange={change}
              required
              aria-invalid={Boolean(nameError)}
              placeholder={t('agentNamePlaceholder')}
            />
          )}
        </div>
      </SettingsRow>
      <SettingsRow
        label={t('description')}
        htmlFor={readOnly ? undefined : descriptionId}
        align="start"
        error={errors?.description}
      >
        <div className="w-full sm:w-104">
          {readOnly ? (
            <p className="whitespace-pre-wrap text-label">{description || '—'}</p>
          ) : (
            <>
              <Textarea
                id={descriptionId}
                name="description"
                variant="description"
                value={description}
                onChange={change}
                aria-invalid={Boolean(errors?.description)}
                rows={2}
                placeholder={t('agentDescriptionPlaceholder')}
                maxLength={255}
              />
              <p className="text-right text-caption text-muted-foreground">{`${[...description].length} / 255`}</p>
            </>
          )}
        </div>
      </SettingsRow>
      <SettingsRow
        label={t('conversationStarters')}
        description={t('conversationStartersDescription')}
        align="start"
      >
        <AgentStartersEditor
          agentId={agentId}
          draftKey={draftKey}
          readOnly={readOnly}
          onDirtyChange={onStartersDirtyChange}
        />
      </SettingsRow>
    </SettingsSection>
  );
});
