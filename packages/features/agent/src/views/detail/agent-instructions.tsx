import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  AlertDialog,
  Button,
  ClampedContent,
  ConversationMarkdown,
  MarkdownEditor,
} from '@batonai/ui/components';
import { Pencil } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useState } from 'react';
import { IAgentService } from '../../agent/agent.interface';
import { agentMessages } from '../i18n';
import { reportedFailure } from '../shared/agent-presentation';

interface AgentInstructionsProps {
  agentId: string;
}

export const AgentInstructions = observer(function AgentInstructions({
  agentId,
}: AgentInstructionsProps) {
  const t = useTranslator(agentMessages);
  const service = useService(IAgentService);
  const agent = service.agent(agentId);
  const model = service.edit(agentId)?.instructions;
  const [editing, setEditing] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const change = usePersistCallback((value: string) =>
    service.setEditDraft(agentId, 'instructions', value),
  );
  const start = usePersistCallback(() => setEditing(true));
  const discard = usePersistCallback(() => {
    service.discardEditDraft(agentId, 'instructions');
    setConfirm(false);
    setEditing(false);
  });
  const cancel = usePersistCallback(() => {
    if (model?.dirty) {
      setConfirm(true);
    } else {
      discard();
    }
  });
  const save = usePersistCallback(() => {
    void service
      .saveInstructions(agentId)
      .then(() => setEditing(false))
      .catch(reportedFailure);
  });
  const editable = Boolean(agent && !agent.archivedAt);
  const active = editable && (editing || Boolean(model?.dirty));

  return (
    <section className="grid gap-2">
      <header className="flex items-center justify-between gap-2">
        <h2 className="text-body font-medium">{t('instructions')}</h2>
        {editable && (
          <Button
            variant="ghost"
            size="xs"
            onClick={active ? cancel : start}
            disabled={model?.saving}
          >
            {!active && <Pencil />}
            {active ? t('cancel') : t('edit')}
          </Button>
        )}
      </header>
      {active ? (
        <>
          <p className="text-caption text-muted-foreground">{t('instructionsEditHint')}</p>
          <MarkdownEditor
            label={t('editInstructionsAria')}
            value={model?.value ?? agent?.instructions ?? ''}
            onChange={change}
            rows={12}
            readOnly={model?.saving}
            actions={
              <Button size="sm" disabled={!model?.dirty || model.saving} onClick={save}>
                {model?.saving ? t('saving') : t('save')}
              </Button>
            }
          />
          {model?.error && (
            <p role="alert" className="text-caption text-destructive">
              {model.error.message}
            </p>
          )}
        </>
      ) : agent?.instructions ? (
        <ClampedContent>
          <ConversationMarkdown text={agent.instructions} appearance="document" />
        </ClampedContent>
      ) : (
        <p className="text-caption text-muted-foreground">{t('noInstructionsYet')}</p>
      )}
      <AlertDialog
        open={confirm}
        onOpenChange={setConfirm}
        onConfirm={discard}
        title={t('discardInstructionsTitle')}
        description={t('discardInstructionsDescription')}
        confirmLabel={t('discard')}
      />
    </section>
  );
});
