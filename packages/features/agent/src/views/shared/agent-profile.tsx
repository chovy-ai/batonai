import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Button, Input, SettingsSection, Textarea } from '@batonai/ui/components';
import { Pencil } from '@batonai/ui/icons';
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
    <>
      <SettingsSection
        title={draft ? t('identitySection') : t('profileSection')}
        headingSize="compact"
      >
        <div className="flex items-start gap-5.5 pl-5.5 pr-5 pt-2.5 pb-4.25">
          <div className="shrink-0 pt-3.5">
            {readOnly ? (
              avatar
            ) : (
              <AgentAvatarDialog
                agentId={agentId}
                draftKey={draftKey}
                trigger={
                  <Button variant="plain" size="profile-avatar" aria-label={t('clickToChange')}>
                    <span className="relative inline-flex">
                      {avatar}
                      <span className="absolute -right-2.25 -bottom-2.25 flex size-5.5 items-center justify-center rounded-full bg-card ring-shadow-control">
                        <Pencil className="size-3 text-muted-foreground" />
                      </span>
                    </span>
                    <span className="text-micro font-normal text-faint-foreground">
                      {t('clickToChange')}
                    </span>
                  </Button>
                }
              />
            )}
          </div>
          <div className="grid min-w-0 flex-1 gap-2.25">
            <div className="grid gap-0.75">
              <label
                className="relative -top-px text-caption leading-3.5 font-medium text-muted-foreground"
                htmlFor={nameId}
              >
                {t('name')}
              </label>
              <Input
                id={nameId}
                appearance="profile-name"
                ref={nameRef}
                name="name"
                value={name}
                onChange={change}
                required
                readOnly={readOnly}
                aria-invalid={Boolean(nameError)}
                placeholder={t('agentNamePlaceholder')}
              />
              {nameError && (
                <p role="alert" className="text-caption text-destructive">
                  {nameError}
                </p>
              )}
            </div>
            <div className="grid gap-0.75">
              <div className="flex items-center justify-between">
                <label
                  className="relative -top-px text-caption leading-3.5 font-medium text-muted-foreground"
                  htmlFor={descriptionId}
                >
                  {t('description')}
                </label>
                <span className="font-mono text-task-chip leading-3.5 text-faint-foreground">
                  {[...description].length} / 255
                </span>
              </div>
              <Textarea
                id={descriptionId}
                name="description"
                variant="profile-description"
                value={description}
                onChange={change}
                readOnly={readOnly}
                aria-invalid={Boolean(errors?.description)}
                rows={1}
                placeholder={t('agentDescriptionPlaceholder')}
                maxLength={255}
              />
              {errors?.description && (
                <p role="alert" className="text-caption text-destructive">
                  {errors.description}
                </p>
              )}
            </div>
          </div>
        </div>
        {edit?.error && (
          <p className="flex items-center gap-2 p-3 text-caption text-destructive" role="alert">
            {edit.error.message}
            <Button variant="link" size="xs" onClick={retry}>
              {t('retry')}
            </Button>
          </p>
        )}
      </SettingsSection>
      <AgentStartersEditor
        agentId={agentId}
        draftKey={draftKey}
        readOnly={readOnly}
        onDirtyChange={onStartersDirtyChange}
      />
    </>
  );
});
