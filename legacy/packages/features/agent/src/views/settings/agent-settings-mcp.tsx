import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  AlertDialog,
  Badge,
  Button,
  LabelBadge,
  SemanticIcon,
  SettingsSection,
} from '@batonai/ui/components';
import { Link, Pencil, Plus, Terminal, Trash } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { type MouseEvent, useState } from 'react';
import { IAgentService } from '../../agent/agent.interface';
import { agentMessages } from '../i18n';
import { reportedFailure } from '../shared/agent-presentation';
import { AgentInheritedMcp } from './agent-inherited-mcp';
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
      <div className="grid gap-7">
        <SettingsSection
          title={t('mcpManagedByBaton')}
          headingSpacing="action"
          action={
            !agent?.archivedAt && (
              <Button size="settings-action-wide" variant="raised" onClick={add}>
                <Plus />
                {t('addMcpServer')}
              </Button>
            )
          }
        >
          {!servers.length && (
            <p className="p-4 text-caption text-muted-foreground">{t('noMcpServersYet')}</p>
          )}
          {servers.map(([name, { url, command, args }]) => (
            <div key={name} className="flex min-h-17 items-center gap-4 px-4 py-3">
              <SemanticIcon tone={url ? 'neutral' : 'mcp'}>
                {url ? <Link /> : <Terminal />}
              </SemanticIcon>
              <div className="grid min-w-0 flex-1 gap-0.5">
                <span className="relative -top-px min-w-0">
                  <LabelBadge label={name}>
                    <Badge
                      size="tag"
                      variant={url ? 'soft' : 'mcp'}
                      className={url ? 'min-w-10.5 font-mono' : 'min-w-12.25 font-mono'}
                    >
                      {url ? 'HTTP' : 'STDIO'}
                    </Badge>
                  </LabelBadge>
                </span>
                {(url || command) && (
                  <code className="truncate text-caption text-muted-foreground">
                    {url || [command, ...args].join(' ')}
                  </code>
                )}
              </div>
              {!agent?.archivedAt && (
                <div className="flex items-center gap-2.5">
                  <Button
                    variant="subtle"
                    size="icon-2xs"
                    aria-label={t('editItemAria', { name })}
                    data-server={name}
                    onClick={edit}
                  >
                    <Pencil className="size-3.75" />
                  </Button>
                  <Button
                    variant="subtle"
                    size="icon-2xs"
                    aria-label={t('deleteItemAria', { name })}
                    data-server={name}
                    onClick={askRemove}
                  >
                    <Trash className="size-3.75" />
                  </Button>
                </div>
              )}
            </div>
          ))}
        </SettingsSection>
        <AgentInheritedMcp agentId={agentId} />
      </div>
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
