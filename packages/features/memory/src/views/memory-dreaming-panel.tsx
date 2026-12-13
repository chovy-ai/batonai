import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Badge, Button, ScrollArea } from '@batonai/ui/components';
import { Play } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { IMemoryService } from '../memory/memory.interface';
import { formatMemoryTime } from './memory-format';
import { memoryMessages } from './memory-i18n';

function statusBadgeVariant(status: string): 'success' | 'error' | 'warning' | 'secondary' {
  if (status === 'completed' || status === 'succeeded') {
    return 'success';
  }
  if (status === 'failed') {
    return 'error';
  }
  if (status === 'running') {
    return 'warning';
  }
  return 'secondary';
}

export const MemoryDreamingPanel = observer(function MemoryDreamingPanel() {
  const memory = useService(IMemoryService);
  const t = useTranslator(memoryMessages);
  const history = memory.model.dreamingHistory;
  const runs = history?.runs ?? [];

  const handleRunSelected = usePersistCallback(() => {
    void memory.runDreaming(false);
  });

  const statusLabel = (status: string) => {
    if (status === 'completed' || status === 'succeeded') {
      return t('dreamingStatusSucceeded');
    }
    if (status === 'failed') {
      return t('dreamingStatusFailed');
    }
    if (status === 'running') {
      return t('dreamingStatusRunning');
    }
    return t('dreamingStatusSkipped');
  };

  return (
    <div className="flex min-h-0 flex-col border-t border-border/60">
      <div className="flex shrink-0 items-center justify-between gap-2 px-3 py-2">
        <div className="min-w-0">
          <div className="text-xs font-medium text-foreground">{t('dreamingHeading')}</div>
          {history?.lastCutoffAt ? (
            <div className="truncate text-2xs text-muted-foreground">
              {t('dreamingLastCutoff', { time: formatMemoryTime(history.lastCutoffAt) })}
            </div>
          ) : null}
        </div>
        <Button
          variant="outline"
          size="xs"
          disabled={!memory.model.selectedStore || memory.model.runningDreaming}
          onClick={handleRunSelected}
        >
          <Play className="size-3" />
          <span>{t('runDreaming')}</span>
        </Button>
      </div>
      <ScrollArea className="max-h-48">
        <div className="flex flex-col gap-1.5 px-3 pb-3">
          {runs.length === 0 ? (
            <div className="py-2 text-2xs text-muted-foreground">{t('dreamingEmpty')}</div>
          ) : (
            runs.slice(0, 10).map((run) => (
              <div
                key={run.id || `${run.startedAt}-${run.status}`}
                className="flex flex-col gap-1 rounded-md border border-border/70 bg-card/60 px-2.5 py-2 text-2xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <Badge variant={statusBadgeVariant(run.status)} size="sm">
                    {statusLabel(run.status)}
                  </Badge>
                  <span className="text-muted-foreground">{formatMemoryTime(run.startedAt)}</span>
                </div>
                <div className="text-muted-foreground">
                  {t('dreamingRunSummary', {
                    notes: run.notesProcessed,
                    marks: run.marksProcessed,
                    sessions: run.sessionsExported,
                  })}
                </div>
                {run.provider || run.model ? (
                  <div className="truncate font-mono text-muted-foreground">
                    {[run.provider, run.model].filter(Boolean).join(' / ')}
                  </div>
                ) : null}
                {run.error ? (
                  <div className="break-words text-destructive-foreground">{run.error}</div>
                ) : null}
              </div>
            ))
          )}
        </div>
      </ScrollArea>
    </div>
  );
});
