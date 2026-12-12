import { useService } from '@batonai/bedrock/di/react';
import { IPullRequestService } from '@batonai/feature-pull-request';
import { PullRequestsWorkspace } from '@batonai/feature-pull-request/views';
import { usePersistCallback } from '@batonai/ui';
import { observer } from 'mobx-react-lite';
import { useEffect } from 'react';
import { useSearchParams } from 'react-router';

function parseRef(repoParam: string | null, numberParam: string | null) {
  if (!repoParam || !numberParam) {
    return undefined;
  }
  const num = Number.parseInt(numberParam, 10);
  if (!Number.isFinite(num) || num <= 0) {
    return undefined;
  }
  const parts = repoParam.split('/').filter(Boolean);
  if (parts.length === 2) {
    return {
      repo: { host: 'github.com', owner: parts[0] ?? '', repo: parts[1] ?? '' },
      number: num,
    };
  }
  if (parts.length === 3) {
    return {
      repo: { host: parts[0] ?? 'github.com', owner: parts[1] ?? '', repo: parts[2] ?? '' },
      number: num,
    };
  }
  return undefined;
}

export interface PullRequestsRouteProps {
  readonly isCompact: boolean;
}

export const PullRequestsRoute = observer(function PullRequestsRoute({
  isCompact,
}: PullRequestsRouteProps) {
  const service = useService(IPullRequestService);
  const [searchParams, setSearchParams] = useSearchParams();
  const repoParam = searchParams.get('repo');
  const numberParam = searchParams.get('number');
  const stateParam = searchParams.get('state');

  useEffect(() => {
    if (stateParam === 'open' || stateParam === 'closed' || stateParam === 'all') {
      service.setListFilters({ state: stateParam });
    }
    const initialRef = parseRef(repoParam, numberParam);
    void service.activate(initialRef);
    return () => {
      service.deactivate();
    };
  }, [numberParam, repoParam, service, stateParam]);

  const handleSelectUrl = usePersistCallback((repoFullName: string, number: number) => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set('repo', repoFullName);
        next.set('number', String(number));
        return next;
      },
      { replace: false },
    );
  });

  const handleClearSelectionUrl = usePersistCallback(() => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete('repo');
        next.delete('number');
        return next;
      },
      { replace: true },
    );
  });

  const handleOpenExternalUrl = usePersistCallback((url: string) => {
    if (typeof window !== 'undefined' && /^https?:\/\//i.test(url)) {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  });

  return (
    <PullRequestsWorkspace
      isCompact={isCompact}
      onSelectPullRequestUrl={handleSelectUrl}
      onClearSelectionUrl={handleClearSelectionUrl}
      onOpenExternalUrl={handleOpenExternalUrl}
    />
  );
});
