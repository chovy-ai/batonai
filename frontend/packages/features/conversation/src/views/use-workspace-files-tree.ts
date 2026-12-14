import { usePersistCallback } from '@batonai/ui';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { IConversationService } from '../conversation/contract/conversation.interface';

export interface DirItem {
  readonly name: string;
  readonly path: string;
  readonly kind: 'file' | 'directory';
}

function sortItems(items: readonly DirItem[]): DirItem[] {
  return [...items].sort((a, b) =>
    a.kind !== b.kind ? (a.kind === 'directory' ? -1 : 1) : a.name.localeCompare(b.name),
  );
}

export function useWorkspaceFilesTree(options: {
  readonly conversation: IConversationService;
  readonly conversationId?: string;
  readonly grantId?: string;
  readonly folderTrail?: string;
  readonly rootLabel: string;
  readonly onFolderTrailChange?: (trail: string) => void;
}) {
  const { conversation, conversationId, grantId, folderTrail, rootLabel, onFolderTrailChange } =
    options;
  const [trackedConversationId, setTrackedConversationId] = useState(conversationId);
  const [currentDir, setCurrentDir] = useState('');
  const [entries, setEntries] = useState<readonly DirItem[]>([]);
  const [childrenByPath, setChildrenByPath] = useState<Record<string, readonly DirItem[]>>({});
  const [expanded, setExpanded] = useState<readonly string[]>([]);
  const [truncated, setTruncated] = useState(false);
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState('');
  const conversationIdRef = useRef(conversationId);
  conversationIdRef.current = conversationId;

  if (trackedConversationId !== conversationId) {
    setTrackedConversationId(conversationId);
    setCurrentDir('');
    setEntries([]);
    setChildrenByPath({});
    setExpanded([]);
    setTruncated(false);
    setFilter('');
  }

  useEffect(() => {
    if (!conversationId) {
      setEntries([]);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    void conversation
      .listWorkspaceDirectory(currentDir, controller.signal, grantId)
      .then((dir) => {
        if (!controller.signal.aborted) {
          setEntries(sortItems(dir.entries));
          setTruncated(dir.truncated);
          setLoading(false);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });
    return () => controller.abort();
  }, [conversation, conversationId, currentDir, grantId]);

  const navigateDirectory = usePersistCallback((nextPath: string) => {
    if (nextPath && (!folderTrail || nextPath.length > folderTrail.length)) {
      onFolderTrailChange?.(nextPath);
    }
    setCurrentDir(nextPath);
    setExpanded([]);
  });

  const toggleFolder = usePersistCallback((path: string) => {
    setExpanded((prev) =>
      prev.includes(path) ? prev.filter((item) => item !== path) : [...prev, path],
    );
    const targetConversationId = conversationId;
    if (!childrenByPath[path] && targetConversationId) {
      void conversation.listWorkspaceDirectory(path, undefined, grantId).then((dir) => {
        if (conversationIdRef.current === targetConversationId) {
          setChildrenByPath((prev) => ({ ...prev, [path]: sortItems(dir.entries) }));
        }
      });
    }
  });

  const flatRows = useMemo(() => {
    const query = filter.trim().toLowerCase();
    const expandedSet = new Set(expanded);
    const collect = (
      list: readonly DirItem[],
      depth: number,
    ): Array<{ item: DirItem; depth: number; isExpanded: boolean }> => {
      const out: Array<{ item: DirItem; depth: number; isExpanded: boolean }> = [];
      for (const item of list) {
        const isExpanded = item.kind === 'directory' && expandedSet.has(item.path);
        const kids = isExpanded ? collect(childrenByPath[item.path] ?? [], depth + 1) : [];
        if (!query || item.name.toLowerCase().includes(query) || kids.length > 0) {
          out.push({ item, depth, isExpanded });
          out.push(...kids);
        }
      }
      return out;
    };
    return collect(entries, 0);
  }, [childrenByPath, entries, expanded, filter]);

  const crumbs = useMemo(() => {
    const full =
      folderTrail && (currentDir === '' || folderTrail.startsWith(`${currentDir}/`))
        ? folderTrail
        : currentDir;
    const parts = full.split('/').filter(Boolean);
    const activeDepth = currentDir ? currentDir.split('/').filter(Boolean).length : 0;
    const list: Array<{ label: string; path: string; isTrail: boolean }> = [
      { label: rootLabel, path: '', isTrail: false },
    ];
    let acc = '';
    for (let i = 0; i < parts.length; i += 1) {
      const part = parts[i] ?? '';
      acc = acc ? `${acc}/${part}` : part;
      list.push({ label: part, path: acc, isTrail: i >= activeDepth });
    }
    return list;
  }, [currentDir, folderTrail, rootLabel]);

  return {
    currentDir,
    entries,
    childrenByPath,
    expanded,
    flatRows,
    crumbs,
    truncated,
    loading,
    filter,
    setFilter,
    navigateDirectory,
    toggleFolder,
  };
}
