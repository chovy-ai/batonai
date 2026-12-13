import { useEffect, useMemo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import {
  type DiffFileEntryView,
  type DiffViewMode,
  isDiffTestFile,
  parseUnifiedDiff,
} from './parse-unified-diff';

export interface DiffSurfaceInitialOptions {
  readonly initialMode: DiffViewMode;
  readonly initialTreeOpen: boolean;
  readonly initialWordWrap?: boolean;
  readonly initialIgnoreWhitespace?: boolean;
  readonly initialHideTestFiles?: boolean;
  readonly initialFilesCollapsed?: boolean;
}

export function useDiffSurfaceState(
  files: readonly DiffFileEntryView[],
  options: DiffSurfaceInitialOptions,
) {
  const {
    initialMode,
    initialTreeOpen,
    initialWordWrap = false,
    initialIgnoreWhitespace = false,
    initialHideTestFiles = false,
    initialFilesCollapsed = false,
  } = options;
  const [mode, setMode] = useState<DiffViewMode>(initialMode);
  const [treeOpen, setTreeOpen] = useState(initialTreeOpen);
  const [wordWrap, setWordWrap] = useState(initialWordWrap);
  const [ignoreWhitespace, setIgnoreWhitespace] = useState(initialIgnoreWhitespace);
  const [hideTestFiles, setHideTestFiles] = useState(initialHideTestFiles);
  const [collapsedState, setCollapsedState] = useState<{
    base: boolean;
    overrides: Record<string, boolean>;
  }>({ base: initialFilesCollapsed, overrides: {} });
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);
  useEffect(() => {
    setWordWrap(initialWordWrap);
  }, [initialWordWrap]);
  useEffect(() => {
    setIgnoreWhitespace(initialIgnoreWhitespace);
  }, [initialIgnoreWhitespace]);
  useEffect(() => {
    setHideTestFiles(initialHideTestFiles);
  }, [initialHideTestFiles]);

  const activeOverrides =
    collapsedState.base === initialFilesCollapsed ? collapsedState.overrides : {};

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

  const collapsedIds = useMemo(() => {
    const resolved: Record<string, boolean> = {};
    for (const file of visibleFiles) {
      resolved[file.id] = activeOverrides[file.id] ?? initialFilesCollapsed;
    }
    return resolved;
  }, [activeOverrides, initialFilesCollapsed, visibleFiles]);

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
    setCollapsedState((prev) => {
      const overrides = prev.base === initialFilesCollapsed ? prev.overrides : {};
      return {
        base: initialFilesCollapsed,
        overrides: { ...overrides, [id]: !(overrides[id] ?? initialFilesCollapsed) },
      };
    });
  });
  const handleToggleCollapseAll = usePersistCallback(() => {
    const nextState = !allCollapsed;
    const next: Record<string, boolean> = {};
    for (const file of visibleFiles) {
      next[file.id] = nextState;
    }
    setCollapsedState({ base: initialFilesCollapsed, overrides: next });
  });
  const selectFile = usePersistCallback((id: string) => {
    setSelectedId(id);
    setCollapsedState((prev) => ({
      base: initialFilesCollapsed,
      overrides: { ...(prev.base === initialFilesCollapsed ? prev.overrides : {}), [id]: false },
    }));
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
