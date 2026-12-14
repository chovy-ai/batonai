import { useService } from '@batonai/bedrock/di/react';
import { IConversationListService } from '@batonai/feature-conversation-list';
import { IPullRequestService } from '@batonai/feature-pull-request';
import { PullRequestsWorkspace } from '@batonai/feature-pull-request/views';
import { usePersistCallback } from '@batonai/ui';
import { observer } from 'mobx-react-lite';
import { useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router';
import {
  parsePullRequestRefFromParams,
  parsePullRequestSearchPatch,
  writePullRequestPrefsToParams,
} from './use-app-shell-state';

export interface PullRequestsRouteProps {
  readonly isCompact: boolean;
}

export const PullRequestsRoute = observer(function PullRequestsRoute({
  isCompact,
}: PullRequestsRouteProps) {
  const service = useService(IPullRequestService);
  const conversationList = useService(IConversationListService);
  const [searchParams, setSearchParams] = useSearchParams();
  const initialSearchRef = useRef(searchParams.toString());
  const mountedRef = useRef(false);

  useEffect(() => {
    const initial = new URLSearchParams(initialSearchRef.current);
    const patch = parsePullRequestSearchPatch(initial);
    if (Object.keys(patch).length > 0) {
      service.setListFilters(patch);
    }
    const initialRef = parsePullRequestRefFromParams(initial.get('repo'), initial.get('number'));
    mountedRef.current = true;
    void service.activate(initialRef);
    return () => {
      mountedRef.current = false;
      service.deactivate();
    };
  }, [service]);

  const repoParam = searchParams.get('repo');
  const numberParam = searchParams.get('number');
  useEffect(() => {
    const targetRef = parsePullRequestRefFromParams(repoParam, numberParam);
    if (!targetRef) {
      return;
    }
    const current = service.model.selectedRef;
    const same =
      current &&
      current.repo.owner.toLowerCase() === targetRef.repo.owner.toLowerCase() &&
      current.repo.repo.toLowerCase() === targetRef.repo.repo.toLowerCase() &&
      current.number === targetRef.number;
    if (!same) {
      void service.selectPullRequest(targetRef);
    }
  }, [numberParam, repoParam, service]);

  const prefs = service.model.list.preferences;
  useEffect(() => {
    if (!mountedRef.current) {
      return;
    }
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        writePullRequestPrefsToParams(next, prefs);
        return next.toString() === prev.toString() ? prev : next;
      },
      { replace: true },
    );
  }, [prefs, setSearchParams]);

  const handleSelectUrl = usePersistCallback((repoFullName: string, number: number) => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set('repo', repoFullName);
        next.set('number', String(number));
        return next;
      },
      { replace: true },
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

  const handleAddProject = usePersistCallback(() => {
    void conversationList.addProject();
  });

  return (
    <PullRequestsWorkspace
      isCompact={isCompact}
      onSelectPullRequestUrl={handleSelectUrl}
      onClearSelectionUrl={handleClearSelectionUrl}
      onOpenExternalUrl={handleOpenExternalUrl}
      onAddProject={handleAddProject}
    />
  );
});
