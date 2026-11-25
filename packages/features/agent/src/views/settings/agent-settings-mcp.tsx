import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { AlertDialog, Badge, Button, SettingsSection } from '@batonai/ui/components';
import { Pencil, Plus, Terminal, Trash } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { type MouseEvent, useState } from 'react';
import { IAgentService } from '../../agent/agent.interface';
import { agentMessages } from '../i18n';
import { reportedFailure } from '../shared/agent-presentation';
import { AgentMcpDialog } from './agent-mcp-dialog';

interface AgentSettingsMcpProps {
  agentId: string;
}

export const AgentSettingsMcp = observer(function AgentSettingsMcp({
  agentId,
}: AgentSettingsMcpProps) {
  const t = useTranslator(agentMessages);
  const service = useService(IAgentService);
  const agent = service.agent(agentId);
  const [editor, setEditor] = useState<{ name?: string }>();
  const [remove, setRemove] = useState<string>();
  const [busy, setBusy] = useState(false);
  const close = usePersistCallback(() => setEditor(undefined));
  const add = usePersistCallback(() => setEditor({}));
  const edit = usePersistCallback((event: MouseEvent<HTMLButtonElement>) =>
    setEditor({ name: event.currentTarget.dataset.server }),
  );
  const askRemove = usePersistCallback((event: MouseEvent<HTMLButtonElement>) =>
    setRemove(event.currentTarget.dataset.server),
  );
  const cancelRemove = usePersistCallback((open: boolean) => {
    if (!open) {
      setRemove(undefined);
    }
  });
  const confirmRemove = usePersistCallback(() => {
    if (remove) {
      setBusy(true);
      void service
        .removeMcpServer(agentId, remove)
        .then(() => setRemove(undefined))
        .catch(reportedFailure)
        .finally(() => setBusy(false));
    }
  });
  const servers = Object.entries(agent?.mcpConfig?.mcpServers ?? {});
  return (
    <>
      <SettingsSection
        title={t('mcpManagedByBaton')}
        headingSize="compact"
        action={
          !agent?.archivedAt && (
            <Button size="sm" variant="outline" onClick={add}>
              <Plus />
              {t('addMcpServer')}
            </Button>
          )
        }
      >
        {!servers.length && (
          <p className="p-4 text-caption text-muted-foreground">{t('noMcpServersYet')}</p>
        )}
        {servers.map(([name, { url, command }]) => (
          <div key={name} className="flex flex-wrap items-center gap-3 p-3">
            <Terminal size={16} className="text-muted-foreground" />
            <div className="grid min-w-0 flex-1">
              <span className="truncate text-label font-medium">{name}</span>
              {agent?.archivedAt && (
                <code className="truncate text-caption text-muted-foreground">
                  {url || command}
                </code>
              )}
            </div>
            <Badge variant="secondary">{url ? 'HTTP' : 'STDIO'}</Badge>
            {!agent?.archivedAt && (
              <>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={t('editItemAria', { name })}
                  data-server={name}
                  onClick={edit}
                >
                  <Pencil />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={t('deleteItemAria', { name })}
                  data-server={name}
                  onClick={askRemove}
                >
                  <Trash />
                </Button>
              </>
            )}
          </div>
        ))}
      </SettingsSection>
      {editor && <AgentMcpDialog agentId={agentId} originalName={editor.name} onClose={close} />}
      <AlertDialog
        open={remove !== undefined}
        onOpenChange={cancelRemove}
        onConfirm={confirmRemove}
        busy={busy}
        title={t('deleteMcpTitle')}
        description={t('deleteMcpDescription', { name: remove ?? '' })}
        confirmLabel={t('delete')}
        variant="destructive"
      />
    </>
  );
});
