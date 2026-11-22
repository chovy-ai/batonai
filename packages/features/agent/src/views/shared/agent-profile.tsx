import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import { Button, Input, SettingsRow, SettingsSection, Textarea } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { type ChangeEvent, useEffect, useId, useRef } from 'react';
import { IAgentService } from '../../agent/agent.interface';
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
    <SettingsSection title={draft ? '身份' : '资料'} headingSize="compact">
      {edit?.error && (
        <p className="flex items-center gap-2 p-3 text-caption text-destructive" role="alert">
          {edit.error.message}
          <Button variant="link" size="xs" onClick={retry}>
            重试
          </Button>
        </p>
      )}
      <SettingsRow label="头像">
        {readOnly ? (
          avatar
        ) : (
          <AgentAvatarDialog
            agentId={agentId}
            draftKey={draftKey}
            trigger={
              <Button variant="ghost" size="icon-lg" aria-label="更换头像">
                {avatar}
              </Button>
            }
          />
        )}
      </SettingsRow>
      <SettingsRow label="名称" htmlFor={readOnly ? undefined : nameId} error={nameError}>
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
              placeholder="例如：代码审查员"
            />
          )}
        </div>
      </SettingsRow>
      <SettingsRow
        label="描述"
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
                placeholder="这个智能体做什么？"
                maxLength={255}
              />
              <p className="text-right text-caption text-muted-foreground">{`${[...description].length} / 255`}</p>
            </>
          )}
        </div>
      </SettingsRow>
      <SettingsRow label="对话开场建议" description="打开与此智能体的对话时显示。" align="start">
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
