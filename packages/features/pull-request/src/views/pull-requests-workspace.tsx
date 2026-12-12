import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Button, Spinner } from '@batonai/ui/components';
import { GitPullRequestArrow, RefreshCw } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import type { MouseEvent } from 'react';
import { IPullRequestService } from '../pull-request/pull-request.interface';
import { pullRequestMessages } from './pull-request-i18n';

export interface PullRequestsWorkspaceProps {
  readonly onSelectPullRequestUrl?: (repoFullName: string, number: number) => void;
  readonly onClearSelectionUrl?: () => void;
  readonly onOpenExternalUrl?: (url: string) => void;
  readonly isCompact?: boolean;
}

export const PullRequestsWorkspace = observer(function PullRequestsWorkspace({
  onSelectPullRequestUrl,
}: PullRequestsWorkspaceProps) {
  const service = useService(IPullRequestService);
  const t = useTranslator(pullRequestMessages);
  const { availability, list, activeDetail } = service.model;

  const handleRefresh = usePersistCallback(() => {
    void service.refreshList();
  });

  const handleRowClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const host = event.currentTarget.dataset.host ?? 'github.com';
    const owner = event.currentTarget.dataset.owner ?? '';
    const repo = event.currentTarget.dataset.repo ?? '';
    const num = Number.parseInt(event.currentTarget.dataset.number ?? '', 10);
    if (!owner || !repo || !Number.isFinite(num)) {
      return;
    }
    void service.selectPullRequest({ repo: { host, owner, repo }, number: num });
    onSelectPullRequestUrl?.(`${owner}/${repo}`, num);
  });

  return (
    <div className="flex min-h-0 flex-1 overflow-hidden bg-background">
      <div className="flex min-h-0 w-96 shrink-0 flex-col border-r border-border">
        <header className="flex h-13 shrink-0 items-center justify-between border-b border-border px-4">
          <div className="flex items-center gap-2">
            <GitPullRequestArrow className="size-4 text-muted-foreground" aria-hidden />
            <h1 className="text-sm font-medium text-foreground">{t('pageTitle')}</h1>
          </div>
          <Button variant="ghost" size="icon-xs" aria-label={t('refresh')} onClick={handleRefresh}>
            <RefreshCw className="size-3.5" />
          </Button>
        </header>
        <div className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto p-3">
          {availability === 'checking' || list.loading ? (
            <div className="flex items-center gap-2 p-3 text-xs text-muted-foreground">
              <Spinner className="size-3.5" />
              <span>{t('loadingList')}</span>
            </div>
          ) : (
            list.filteredItems.map((item) => (
              <Button
                key={`${item.owner}/${item.repo}#${item.number}`}
                variant="ghost"
                data-host={item.host}
                data-owner={item.owner}
                data-repo={item.repo}
                data-number={String(item.number)}
                className="h-auto justify-start px-2.5 py-2 text-left"
                onClick={handleRowClick}
              >
                <span className="truncate text-xs font-medium text-foreground">
                  #{item.number} {item.title}
                </span>
              </Button>
            ))
          )}
        </div>
      </div>
      <section className="flex min-h-0 min-w-0 flex-1 flex-col p-6">
        {activeDetail?.pullRequest ? (
          <h2 className="text-base font-semibold text-foreground">
            #{activeDetail.pullRequest.number} {activeDetail.pullRequest.title}
          </h2>
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center gap-1 text-center">
            <p className="text-sm font-medium text-foreground">{t('selectPromptTitle')}</p>
            <p className="text-xs text-muted-foreground">{t('selectPromptDescription')}</p>
          </div>
        )}
      </section>
    </div>
  );
});
