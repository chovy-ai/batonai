import { usePersistCallback } from '@batonai/ui';
import { useEffect, useMemo, useState } from 'react';
import type { IConversationService } from '../conversation/conversation.interface';
import type { SessionDiffFileRecord } from './workspace-diff-card';
import { parseSessionUnifiedDiff } from './workspace-diff-parser';

export function useWorkspaceDiffState(conversation: IConversationService) {
  const [refreshing, setRefreshing] = useState(false);
  const [collapsedIds, setCollapsedIds] = useState<Record<string, boolean>>({});
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [diffCache, setDiffCache] = useState<Record<string, { diff?: string; loading: boolean }>>(
    {},
  );

  const changeFiles = useMemo<readonly SessionDiffFileRecord[]>(() => {
    const byPath = new Map<string, SessionDiffFileRecord>();
    for (const resource of conversation.model.resources) {
      if (resource.kind !== 'change') {
        continue;
      }
      const id = `${resource.seq}:${resource.change.index}`;
      const cached = diffCache[id];
      byPath.set(resource.change.path, {
        id,
        path: resource.change.path,
        kind: resource.change.kind,
        movePath: resource.change.movePath,
        seq: resource.seq,
        index: resource.change.index,
        hasDiff: resource.change.hasDiff,
        diff: cached?.diff,
        loading: cached?.loading ?? false,
      });
    }
    return [...byPath.values()];
  }, [conversation.model.resources, diffCache]);

  useEffect(() => {
    const controller = new AbortController();
    for (const file of changeFiles) {
      if (!file.hasDiff || diffCache[file.id]) {
        continue;
      }
      setDiffCache((prev) => ({ ...prev, [file.id]: { loading: true } }));
      void conversation
        .readChange(file.seq, file.index, controller.signal)
        .then((edit) => {
          if (!controller.signal.aborted) {
            setDiffCache((prev) => ({
              ...prev,
              [file.id]: { diff: edit.diff ?? '', loading: false },
            }));
          }
        })
        .catch(() => {
          if (!controller.signal.aborted) {
            setDiffCache((prev) => ({ ...prev, [file.id]: { diff: '', loading: false } }));
          }
        });
    }
    return () => controller.abort();
  }, [changeFiles, conversation, diffCache]);

  const totals = useMemo(() => {
    let additions = 0;
    let deletions = 0;
    for (const file of changeFiles) {
      const parsed = parseSessionUnifiedDiff(file.diff ?? '');
      additions += parsed.additions;
      deletions += parsed.deletions;
    }
    return { additions, deletions };
  }, [changeFiles]);

  const allCollapsed = changeFiles.length > 0 && changeFiles.every((item) => collapsedIds[item.id]);

  const toggleCard = usePersistCallback((id: string) => {
    setCollapsedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  });
  const toggleAll = usePersistCallback(() => {
    const nextVal = !allCollapsed;
    const next: Record<string, boolean> = {};
    for (const file of changeFiles) {
      next[file.id] = nextVal;
    }
    setCollapsedIds(next);
  });
  const refresh = usePersistCallback(() => {
    setRefreshing(true);
    setDiffCache({});
    void conversation.refreshResources().finally(() => setRefreshing(false));
  });
  const selectFile = usePersistCallback((id: string) => {
    setSelectedId(id);
    setCollapsedIds((prev) => ({ ...prev, [id]: false }));
  });

  return {
    changeFiles,
    totals,
    refreshing,
    collapsedIds,
    selectedId,
    allCollapsed,
    toggleCard,
    toggleAll,
    refresh,
    selectFile,
  };
}
