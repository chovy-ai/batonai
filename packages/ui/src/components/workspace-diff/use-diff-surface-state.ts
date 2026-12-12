import { useMemo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import {
  type DiffFileEntryView,
  type DiffViewMode,
  isDiffTestFile,
  parseUnifiedDiff,
} from './parse-unified-diff';

export function useDiffSurfaceState(
  files: readonly DiffFileEntryView[],
  initialMode: DiffViewMode,
  initialTreeOpen: boolean,
) {
  const [mode, setMode] = useState<DiffViewMode>(initialMode);
  const [treeOpen, setTreeOpen] = useState(initialTreeOpen);
  const [wordWrap, setWordWrap] = useState(false);
  const [ignoreWhitespace, setIgnoreWhitespace] = useState(false);
  const [hideTestFiles, setHideTestFiles] = useState(false);
  const [collapsedIds, setCollapsedIds] = useState<Record<string, boolean>>({});
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const testFileCount = useMemo(
    () => files.filter((file) => isDiffTestFile(file.path)).length,
    [files],
  );

  const visibleFiles = useMemo(
    () => (hideTestFiles ? files.filter((file) => !isDiffTestFile(file.path)) : files),
    [files, hideTestFiles],
  );

  const totals = useMemo(() => {
    let additions = 0;
    let deletions = 0;
    for (const file of visibleFiles) {
      const parsed = parseUnifiedDiff(file.diff ?? '', ignoreWhitespace);
      additions += parsed.additions;
      deletions += parsed.deletions;
    }
    return { additions, deletions };
  }, [ignoreWhitespace, visibleFiles]);

  const allCollapsed =
    visibleFiles.length > 0 && visibleFiles.every((file) => collapsedIds[file.id]);
  const modeValue = useMemo(() => [mode], [mode]);

  const handleModeChange = usePersistCallback((values: readonly string[]) => {
    const next = values[0];
    if (next === 'unified' || next === 'split') {
      setMode(next);
    }
  });
  const handleToggleCard = usePersistCallback((id: string) => {
    setCollapsedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  });
  const handleToggleCollapseAll = usePersistCallback(() => {
    const nextState = !allCollapsed;
    const next: Record<string, boolean> = {};
    for (const file of visibleFiles) {
      next[file.id] = nextState;
    }
    setCollapsedIds(next);
  });
  const selectFile = usePersistCallback((id: string) => {
    setSelectedId(id);
    setCollapsedIds((prev) => ({ ...prev, [id]: false }));
  });
  const showTestFiles = usePersistCallback(() => {
    setHideTestFiles(false);
  });

  return {
    mode,
    modeValue,
    treeOpen,
    setTreeOpen,
    wordWrap,
    setWordWrap,
    ignoreWhitespace,
    setIgnoreWhitespace,
    hideTestFiles,
    setHideTestFiles,
    showTestFiles,
    testFileCount,
    visibleFiles,
    collapsedIds,
    selectedId,
    totals,
    allCollapsed,
    handleModeChange,
    handleToggleCard,
    handleToggleCollapseAll,
    selectFile,
  };
}
