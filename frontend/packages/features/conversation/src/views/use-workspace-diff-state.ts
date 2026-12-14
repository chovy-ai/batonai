import { usePersistCallback } from '@batonai/ui';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { IConversationService } from '../conversation/contract/conversation.interface';
import type { SessionDiffFileRecord } from './workspace-diff-card';
import { parseSessionUnifiedDiff } from './workspace-diff-parser';

type RawDiffFile = Omit<SessionDiffFileRecord, 'diff' | 'loading'>;

export function useWorkspaceDiffState(conversation: IConversationService) {
  const conversationId = conversation.model.conversationId;
  const [refreshing, setRefreshing] = useState(false);
  const [refreshToken, setRefreshToken] = useState(0);
  const [collapsedIds, setCollapsedIds] = useState<Record<string, boolean>>({});
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [diffCache, setDiffCache] = useState<Record<string, { diff?: string; loading: boolean }>>(
    {},
  );
  const requestedIdsRef = useRef<Set<string>>(new Set());
  const controllersRef = useRef<Map<string, AbortController>>(new Map());
  const prevConversationIdRef = useRef(conversationId);

  const abortAll = usePersistCallback(() => {
    for (const controller of controllersRef.current.values()) {
      controller.abort();
    }
    controllersRef.current.clear();
    requestedIdsRef.current.clear();
  });

  const rawChangeFiles = useMemo<readonly RawDiffFile[]>(() => {
    const byPath = new Map<string, RawDiffFile>();
    for (const resource of conversation.model.resources) {
      if (resource.kind !== 'change') {
        continue;
      }
      const id = `${resource.seq}:${resource.change.index}`;
      byPath.set(resource.change.path, {
        id,
        path: resource.change.path,
        kind: resource.change.kind,
        movePath: resource.change.movePath,
        seq: resource.seq,
        index: resource.change.index,
        hasDiff: resource.change.hasDiff,
      });
    }
    return [...byPath.values()];
  }, [conversation.model.resources]);

  const changeFiles = useMemo<readonly SessionDiffFileRecord[]>(
    () =>
      rawChangeFiles.map((file) => {
        const cached = diffCache[file.id];
        return {
          ...file,
          diff: cached?.diff,
          loading: cached?.loading ?? false,
        };
      }),
    [diffCache, rawChangeFiles],
  );

  useEffect(() => {
    if (prevConversationIdRef.current !== conversationId) {
      prevConversationIdRef.current = conversationId;
      abortAll();
      setDiffCache({});
      setCollapsedIds({});
      setSelectedId(null);
    }
  }, [conversationId]);

  useEffect(() => {
    void refreshToken;
    if (!conversationId) {
      return;
    }
    for (const file of rawChangeFiles) {
      if (!file.hasDiff || requestedIdsRef.current.has(file.id)) {
        continue;
      }
      requestedIdsRef.current.add(file.id);
      const controller = new AbortController();
      controllersRef.current.set(file.id, controller);
      setDiffCache((prev) => ({ ...prev, [file.id]: { loading: true } }));
      void conversation
        .readChange(file.seq, file.index, controller.signal)
        .then((edit) => {
          controllersRef.current.delete(file.id);
          if (!controller.signal.aborted) {
            setDiffCache((prev) => ({
              ...prev,
              [file.id]: { diff: edit.diff ?? '', loading: false },
            }));
          }
        })
        .catch(() => {
          controllersRef.current.delete(file.id);
          if (!controller.signal.aborted) {
            setDiffCache((prev) => ({ ...prev, [file.id]: { diff: '', loading: false } }));
          }
        });
    }
  }, [conversation, conversationId, rawChangeFiles, refreshToken]);

  useEffect(() => () => abortAll(), []);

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
    abortAll();
    setRefreshing(true);
    setDiffCache({});
    setRefreshToken((prev) => prev + 1);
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
