import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  Badge,
  Button,
  Empty,
  EmptyDescription,
  EmptyTitle,
  RefreshIcon,
  SharedTooltipTrigger,
  Toggle,
  ToggleGroup,
  ToggleGroupItem,
} from '@batonai/ui/components';
import { ChevronsUpDown, FileDiff, PanelLeft, WrapText } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { type MouseEvent, useEffect, useMemo, useRef, useState } from 'react';
import { IConversationService } from '../conversation/conversation.interface';
import { conversationMessages } from './conversation-i18n';
import { useWorkspaceDiffState } from './use-workspace-diff-state';
import { WorkspaceDiffCard } from './workspace-diff-card';

export interface WorkspaceDiffViewProps {
  readonly targetPath?: string;
  readonly onOpenFile?: (path: string) => void;
}

export const WorkspaceDiffView = observer(function WorkspaceDiffView({
  targetPath,
  onOpenFile,
}: WorkspaceDiffViewProps) {
  const conversation = useService(IConversationService);
  const t = useTranslator(conversationMessages);
  const [mode, setMode] = useState<'unified' | 'split'>('unified');
  const [treeOpen, setTreeOpen] = useState(false);
  const [wordWrap, setWordWrap] = useState(false);
  const diff = useWorkspaceDiffState(conversation);
  const cardRefs = useRef<Map<string, HTMLDivElement>>(new Map());

  const scrollCardIntoView = usePersistCallback((id: string) => {
    cardRefs.current.get(id)?.scrollIntoView?.({ block: 'nearest' });
  });

  useEffect(() => {
    if (!targetPath) {
      return;
    }
    const matched = diff.changeFiles.find(
      (item) => item.path === targetPath || item.movePath === targetPath,
    );
    if (matched) {
      diff.selectFile(matched.id);
      scrollCardIntoView(matched.id);
    }
  }, [diff.changeFiles, diff.selectFile, targetPath]);

  const modeValue = useMemo(() => [mode], [mode]);
  const handleModeChange = usePersistCallback((values: readonly string[]) => {
    const next = values[0];
    if (next === 'unified' || next === 'split') {
      setMode(next);
    }
  });
  const handleSelectTree = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const id = event.currentTarget.dataset.fileId;
    if (id) {
      diff.selectFile(id);
      scrollCardIntoView(id);
    }
  });

  return (
    <div data-slot="workspace-diff-view" className="flex h-full min-h-0 flex-col bg-background">
      <div className="flex h-9 shrink-0 items-center justify-between gap-2 border-b border-border/60 px-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <SharedTooltipTrigger label={t('diffToggleTree')} side="bottom">
            <Toggle
              variant="ghost"
              size="xs"
              pressed={treeOpen}
              aria-label={t('diffToggleTree')}
              onPressedChange={setTreeOpen}
            >
              <PanelLeft className="size-3.5" aria-hidden />
            </Toggle>
          </SharedTooltipTrigger>
          <Badge variant="secondary" size="sm">{`${diff.changeFiles.length}`}</Badge>
          {diff.totals.additions > 0 ? (
            <span className="font-mono text-2xs text-diff-addition-foreground tabular-nums">{`+${diff.totals.additions}`}</span>
          ) : null}
          {diff.totals.deletions > 0 ? (
            <span className="font-mono text-2xs text-diff-deletion-foreground tabular-nums">{`-${diff.totals.deletions}`}</span>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <ToggleGroup value={modeValue} onValueChange={handleModeChange}>
            <ToggleGroupItem value="unified">{t('diffUnified')}</ToggleGroupItem>
            <ToggleGroupItem value="split">{t('diffSplit')}</ToggleGroupItem>
          </ToggleGroup>
          <SharedTooltipTrigger label={t('diffWordWrap')} side="bottom">
            <Toggle
              variant="ghost"
              size="xs"
              pressed={wordWrap}
              aria-label={t('diffWordWrap')}
              onPressedChange={setWordWrap}
            >
              <WrapText className="size-3.5" aria-hidden />
            </Toggle>
          </SharedTooltipTrigger>
          <SharedTooltipTrigger
            label={diff.allCollapsed ? t('diffExpandAll') : t('diffCollapseAll')}
            side="bottom"
          >
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label={diff.allCollapsed ? t('diffExpandAll') : t('diffCollapseAll')}
              onClick={diff.toggleAll}
            >
              <ChevronsUpDown className="size-3.5" aria-hidden />
            </Button>
          </SharedTooltipTrigger>
          <SharedTooltipTrigger label={t('diffRefresh')} side="bottom">
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label={t('diffRefresh')}
              onClick={diff.refresh}
            >
              <RefreshIcon refreshing={diff.refreshing} className="size-3.5" />
            </Button>
          </SharedTooltipTrigger>
        </div>
      </div>

      {diff.changeFiles.length === 0 ? (
        <Empty className="h-full">
          <EmptyTitle>{t('diffEmptyTitle')}</EmptyTitle>
          <EmptyDescription>{t('diffEmptyDescription')}</EmptyDescription>
        </Empty>
      ) : (
        <div className="flex min-h-0 flex-1 overflow-hidden">
          {treeOpen ? (
            <div className="w-48 shrink-0 overflow-y-auto border-r border-border/60 p-1.5">
              {diff.changeFiles.map((file) => (
                <Button
                  key={file.id}
                  variant={diff.selectedId === file.id ? 'secondary' : 'ghost'}
                  size="xs"
                  data-file-id={file.id}
                  onClick={handleSelectTree}
                  className="h-7 w-full justify-start gap-1.5 px-2 text-xs"
                >
                  <FileDiff className="size-3 shrink-0" aria-hidden />
                  <span className="min-w-0 flex-1 truncate text-left">
                    {file.path.split('/').pop() ?? file.path}
                  </span>
                </Button>
              ))}
            </div>
          ) : null}
          <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2 overflow-y-auto p-3">
            {diff.changeFiles.map((file) => (
              <div
                key={file.id}
                ref={(node) => {
                  if (node) {
                    cardRefs.current.set(file.id, node);
                  } else {
                    cardRefs.current.delete(file.id);
                  }
                }}
                data-diff-path={file.path}
              >
                <WorkspaceDiffCard
                  file={file}
                  mode={mode}
                  wordWrap={wordWrap}
                  collapsed={Boolean(diff.collapsedIds[file.id])}
                  onToggle={diff.toggleCard}
                  onOpenFile={onOpenFile}
                />
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
});
