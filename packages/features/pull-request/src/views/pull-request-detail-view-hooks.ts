import { usePersistCallback } from '@batonai/ui';
import type { PullRequestDetailGhostSeed, PullRequestDetailTabId } from '@batonai/ui/components';
import { type UIEvent, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { IPullRequestModel } from '../pull-request/contract/pull-request.interface';

const condensedByPrKey = new Map<string, Partial<Record<PullRequestDetailTabId, boolean>>>();

export function usePullRequestDetailShell(prKey: string, activeTab: PullRequestDetailTabId) {
  const [mountedTabs, setMountedTabs] = useState<ReadonlySet<PullRequestDetailTabId>>(
    () => new Set<PullRequestDetailTabId>([activeTab]),
  );
  const [condensedByTab, setCondensedByTab] = useState<
    Partial<Record<PullRequestDetailTabId, boolean>>
  >(() => (prKey ? (condensedByPrKey.get(prKey) ?? {}) : {}));

  const foldRef = useRef<HTMLDivElement | null>(null);
  const condensedRowRef = useRef<HTMLDivElement | null>(null);
  const compensationRef = useRef<{
    tab: PullRequestDetailTabId;
    scroller: HTMLElement;
    target: number;
  } | null>(null);

  const [scopedKey, setScopedKey] = useState(prKey);
  if (scopedKey !== prKey) {
    setScopedKey(prKey);
    setMountedTabs(new Set<PullRequestDetailTabId>([activeTab]));
    setCondensedByTab(prKey ? (condensedByPrKey.get(prKey) ?? {}) : {});
  }

  useEffect(() => {
    setMountedTabs((prev) => {
      if (prev.has(activeTab)) {
        return prev;
      }
      const next = new Set(prev);
      next.add(activeTab);
      return next;
    });
  }, [activeTab]);

  const condensed = condensedByTab[activeTab] ?? false;

  useLayoutEffect(() => {
    const compensation = compensationRef.current;
    if (compensation === null) {
      return;
    }
    compensationRef.current = null;
    if (!condensed || compensation.tab !== activeTab) {
      return;
    }
    compensation.scroller.scrollTop = Math.max(0, compensation.target);
  }, [condensed, activeTab]);

  const handleTabIntent = usePersistCallback((tab: PullRequestDetailTabId) => {
    setMountedTabs((prev) => {
      if (prev.has(tab)) {
        return prev;
      }
      const next = new Set(prev);
      next.add(tab);
      return next;
    });
  });

  const handleScrollCapture = usePersistCallback((event: UIEvent<HTMLDivElement>) => {
    const target = event.target;
    if (!(target instanceof HTMLElement)) {
      return;
    }
    if (target.scrollHeight <= target.clientHeight + 8) {
      return;
    }
    const top = target.scrollTop;
    const previous = condensedByTab[activeTab] ?? false;
    const foldHeight = foldRef.current?.scrollHeight ?? 0;
    let next = previous;
    if (previous) {
      if (top < 4 && foldHeight > 0) {
        next = false;
      }
    } else if (foldHeight > 0 && top > foldHeight + 32) {
      const chromeDelta = foldHeight - (condensedRowRef.current?.scrollHeight ?? 0);
      compensationRef.current = { tab: activeTab, scroller: target, target: top - chromeDelta };
      next = true;
    }
    if (next === previous) {
      return;
    }
    const nextByTab = { ...condensedByTab, [activeTab]: next };
    if (prKey) {
      condensedByPrKey.set(prKey, nextByTab);
    }
    setCondensedByTab(nextByTab);
  });

  return {
    mountedTabs,
    condensed,
    foldRef,
    condensedRowRef,
    handleTabIntent,
    handleScrollCapture,
  };
}

export function findPullRequestDetailSeed(
  model: IPullRequestModel,
): PullRequestDetailGhostSeed | null {
  const detail = model.activeDetail;
  if (!detail) {
    return null;
  }
  const listed = model.list.items.find(
    (item) =>
      item.number === detail.ref.number &&
      item.owner.toLowerCase() === detail.ref.repo.owner.toLowerCase() &&
      item.repo.toLowerCase() === detail.ref.repo.repo.toLowerCase(),
  );
  if (!listed) {
    return null;
  }
  return {
    repository: `${listed.owner}/${listed.repo}`,
    number: listed.number,
    title: listed.title,
    htmlUrl: listed.htmlUrl,
    status: listed.status,
    isDraft: listed.isDraft,
    author: listed.author,
    updatedAt: listed.updatedAt,
    baseBranch: listed.baseBranch,
    headBranch: listed.headBranch,
    additions: listed.additions,
    deletions: listed.deletions,
    changedFiles: listed.changedFiles,
    checksStatus: listed.checksStatus,
    labels: listed.labels,
  };
}
