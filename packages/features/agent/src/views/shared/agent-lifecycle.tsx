import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { AlertDialog, Button } from '@batonai/ui/components';
import { Archive, RotateCcw } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useState } from 'react';
import { IAgentService } from '../../agent/agent.interface';
import { agentMessages } from '../i18n';
import { reportedFailure } from './agent-presentation';

export const AgentLifecycle = observer(function AgentLifecycle({ agentId }: { agentId: string }) {
  const t = useTranslator(agentMessages);
  const service = useService(IAgentService);
  const archived = Boolean(service.agent(agentId)?.archivedAt);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const ask = usePersistCallback(() => setOpen(true));
  const confirm = usePersistCallback(() => {
    setBusy(true);
    void (archived ? service.restore(agentId) : service.archive(agentId))
      .then(() => setOpen(false))
      .catch(reportedFailure)
      .finally(() => setBusy(false));
  });
  return (
    <>
      <div className="flex min-h-15 items-center justify-between gap-4 rounded-xl bg-group pl-4.5 pr-4 py-2.5 ring-shadow">
        <div className="grid gap-0.5">
          <h2 className="text-body font-medium">
            {archived ? t('restoreAgent') : t('archiveAgent')}
          </h2>
          <p className="relative -top-px text-caption text-muted-foreground">{t('archiveHint')}</p>
        </div>
        <Button
          size="settings-archive"
          variant={archived ? 'outline' : 'destructive'}
          onClick={ask}
        >
          {archived ? <RotateCcw className="size-3.5" /> : <Archive className="size-3.5" />}
          {archived ? t('restore') : t('archiveAgent')}
        </Button>
      </div>
      <AlertDialog
        open={open}
        onOpenChange={setOpen}
        onConfirm={confirm}
        busy={busy}
        title={archived ? t('restoreAgent') : t('archiveAgentTitle')}
        description={t('archiveAgentDescription')}
        confirmLabel={archived ? t('restore') : t('archiveAgent')}
        variant={archived ? 'default' : 'destructive'}
      />
    </>
  );
});
