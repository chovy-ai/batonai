import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { AlertDialog, Button, Dialog, Input, Label, Tabs, Textarea } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { type ChangeEvent, useId, useMemo, useState } from 'react';
import { IAgentService } from '../../agent/agent.interface';
import { agentMessages } from '../i18n';
import { reportedFailure } from '../shared/agent-presentation';
import { AgentMcpForm } from './agent-mcp-form';
import { useAgentMcpDraft } from './use-agent-mcp-draft';

interface AgentMcpDialogProps {
  agentId: string;
  originalName?: string;
  onClose: () => void;
}

export const AgentMcpDialog = observer(function AgentMcpDialog({
  agentId,
  originalName,
  onClose,
}: AgentMcpDialogProps) {
  const t = useTranslator(agentMessages);
  const service = useService(IAgentService);
  const model = service.edit(agentId)?.mcpServer;
  const { name, server } = useAgentMcpDraft(agentId, originalName);
  const nameId = useId();
  const [mode, setMode] = useState('form');
  const [json, setJson] = useState('');
  const [jsonChanged, setJsonChanged] = useState(false);
  const [formPending, setFormPending] = useState(false);
  const [error, setError] = useState<string>();
  const [confirm, setConfirm] = useState(false);
  const changeName = usePersistCallback((event: ChangeEvent<HTMLInputElement>) => {
    service.setEditDraft(agentId, 'mcpServer', {
      originalName,
      name: event.currentTarget.value,
      server,
    });
  });
  const changeJson = usePersistCallback((event: ChangeEvent<HTMLTextAreaElement>) => {
    setJson(event.currentTarget.value);
    setJsonChanged(true);
    setError(undefined);
  });
  const parsed = usePersistCallback(() => {
    const result = service.parseMcpServer(json);
    if ('error' in result) {
      setError(result.error);
      return undefined;
    }
    return result.server;
  });
  const switchMode = usePersistCallback((next: string) => {
    if (next === 'json') {
      const payload = server.url
        ? { url: server.url }
        : {
            command: server.command,
            ...(server.args.length ? { args: server.args } : {}),
            ...(Object.keys(server.env).length ? { env: server.env } : {}),
          };
      setJson(JSON.stringify(payload, null, 2));
      setJsonChanged(false);
    } else if (jsonChanged) {
      const config = parsed();
      if (!config) {
        return;
      }
      service.setEditDraft(agentId, 'mcpServer', { originalName, name, server: config });
      setJsonChanged(false);
    }
    setMode(next);
  });
  const discard = usePersistCallback(() => {
    service.discardEditDraft(agentId, 'mcpServer');
    onClose();
  });
  const close = usePersistCallback(() => {
    if (model?.dirty || jsonChanged || formPending) {
      setConfirm(true);
    } else {
      discard();
    }
  });
  const changeOpen = usePersistCallback((open: boolean) => {
    if (!open) {
      close();
    }
  });
  const save = usePersistCallback(() => {
    const config = mode === 'json' ? parsed() : server;
    if (!config) {
      return;
    }
    if (!config.url.trim() && !config.command.trim()) {
      setError(t('mcpMissingEndpoint'));
      return;
    }
    service.setEditDraft(agentId, 'mcpServer', { originalName, name: name.trim(), server: config });
    void service.saveMcpServer(agentId).then(onClose).catch(reportedFailure);
  });
  const items = useMemo(
    () => [
      {
        value: 'form',
        label: t('mcpModeVisual'),
        content: (
          <AgentMcpForm
            agentId={agentId}
            originalName={originalName}
            onPendingChange={setFormPending}
          />
        ),
      },
      {
        value: 'json',
        label: t('mcpModeJson'),
        disabled: formPending,
        content: (
          <div className="grid gap-2">
            <p className="text-caption text-muted-foreground">{t('mcpJsonDescription')}</p>
            <Textarea
              aria-label={t('mcpJsonAria')}
              variant="code"
              rows={12}
              value={json}
              onChange={changeJson}
              spellCheck={false}
            />
          </div>
        ),
      },
    ],
    [t, agentId, originalName, json, formPending],
  );
  return (
    <>
      <Dialog
        title={originalName ? t('editMcpServer') : t('addMcpServer')}
        open
        onOpenChange={changeOpen}
        busy={model?.saving}
        backdrop="blur"
        width="wide"
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={close} disabled={model?.saving}>
              {t('cancel')}
            </Button>
            <Button
              size="sm"
              onClick={save}
              disabled={!name.trim() || formPending || model?.saving}
            >
              {model?.saving ? t('saving') : originalName ? t('save') : t('add')}
            </Button>
          </>
        }
      >
        <div className="grid gap-4">
          <div className="grid gap-1.5">
            <Label htmlFor={nameId}>{t('name')}</Label>
            <Input id={nameId} value={name} onChange={changeName} required />
          </div>
          <div className="grid gap-1.5">
            <h3 className="text-label font-medium">{t('mcpConfigMode')}</h3>
            <Tabs
              label={t('mcpConfigMode')}
              appearance="segmented"
              value={mode}
              onValueChange={switchMode}
              items={items}
            />
          </div>
          {(error || model?.error) && (
            <p role="alert" className="text-caption text-destructive">
              {error ?? model?.error?.message}
            </p>
          )}
        </div>
      </Dialog>
      <AlertDialog
        open={confirm}
        onOpenChange={setConfirm}
        onConfirm={discard}
        title={t('discardMcpTitle')}
        description={t('discardMcpDescription')}
        confirmLabel={t('discard')}
      />
    </>
  );
});
