import { useService } from '@batonai/bedrock/di/react';
import { cn, usePersistCallback, useTranslator } from '@batonai/ui';
import {
  Button,
  Empty,
  EmptyDescription,
  EmptyTitle,
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  SharedTooltipTrigger,
  Spinner,
} from '@batonai/ui/components';
import { ChevronRight, ExternalLink, Folder, Search } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { type ChangeEvent, type MouseEvent, type ReactNode, useState } from 'react';
import { IConversationService } from '../conversation/conversation.interface';
import { conversationMessages } from './conversation-i18n';
import { useWorkspaceFilesTree } from './use-workspace-files-tree';
import {
  WorkspaceFilePreviewPane,
  type WorkspaceFileWebContent,
} from './workspace-file-preview-pane';
import { WorkspaceFilesRow } from './workspace-files-row';

export type { WorkspaceFileWebContent };

export interface WorkspaceFilesViewProps {
  readonly mode: 'directory' | 'file';
  readonly filePath?: string;
  readonly grantId?: string;
  readonly folderTrail?: string;
  readonly onOpenFile: (path: string) => void;
  readonly onFolderTrailChange?: (trail: string) => void;
  readonly onOpenInEditor?: (cwd: string) => void;
  readonly renderWebPreview?: (content: WorkspaceFileWebContent) => ReactNode;
}

export const WorkspaceFilesView = observer(function WorkspaceFilesView({
  mode,
  filePath,
  grantId,
  folderTrail,
  onOpenFile,
  onFolderTrailChange,
  onOpenInEditor,
  renderWebPreview,
}: WorkspaceFilesViewProps) {
  const conversation = useService(IConversationService);
  const t = useTranslator(conversationMessages);
  const [treeOpen, setTreeOpen] = useState(false);

  const tree = useWorkspaceFilesTree({
    conversation,
    conversationId: conversation.model.conversationId,
    grantId,
    folderTrail,
    rootLabel: t('filesRoot'),
    onFolderTrailChange,
  });

  const handleEntryClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const path = event.currentTarget.dataset.entryPath;
    if (!path) {
      return;
    }
    if (event.currentTarget.dataset.entryKind === 'directory') {
      tree.toggleFolder(path);
    } else {
      onOpenFile(path);
    }
  });
  const handleCrumbClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const next = event.currentTarget.dataset.dirPath;
    if (next !== undefined) {
      tree.navigateDirectory(next);
    }
  });
  const handleFilterChange = usePersistCallback((event: ChangeEvent<HTMLInputElement>) => {
    tree.setFilter(event.target.value);
  });
  const handleToggleTree = usePersistCallback(() => setTreeOpen((prev) => !prev));
  const handlePreviewNavigateDirectory = usePersistCallback((nextPath: string) => {
    tree.navigateDirectory(nextPath);
    setTreeOpen(true);
  });
  const handleOpenEditor = usePersistCallback(() => {
    if (conversation.model.cwd) {
      onOpenInEditor?.(conversation.model.cwd);
    }
  });

  const treePane = (
    <div className="flex h-full min-h-0 flex-col bg-background">
      <div className="flex h-9 shrink-0 items-center justify-between gap-1 border-b border-border/60 px-2">
        <div className="flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto text-xs">
          {tree.crumbs.map((crumb, idx) => (
            <div key={crumb.path || 'root'} className="flex shrink-0 items-center gap-0.5">
              {idx > 0 ? (
                <ChevronRight className="size-3 text-muted-foreground/60" aria-hidden />
              ) : null}
              <Button
                variant="ghost"
                size="xs"
                data-dir-path={crumb.path}
                onClick={handleCrumbClick}
                className={cn(
                  'h-6 px-1.5',
                  crumb.isTrail ? 'italic text-muted-foreground/60' : 'text-foreground',
                )}
              >
                {idx === 0 ? <Folder className="size-3" aria-hidden /> : null}
                <span className="max-w-28 truncate">{crumb.label}</span>
              </Button>
            </div>
          ))}
        </div>
        {onOpenInEditor && conversation.model.cwd ? (
          <SharedTooltipTrigger label={t('filesOpenInEditor')} side="bottom">
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label={t('filesOpenInEditor')}
              onClick={handleOpenEditor}
            >
              <ExternalLink className="size-3.5" aria-hidden />
            </Button>
          </SharedTooltipTrigger>
        ) : null}
      </div>
      <div className="shrink-0 border-b border-border/60 px-2 py-1.5">
        <InputGroup variant="ghost">
          <InputGroupAddon align="inline-start">
            <Search className="size-3.5 text-muted-foreground" aria-hidden />
          </InputGroupAddon>
          <InputGroupInput
            size="sm"
            value={tree.filter}
            onChange={handleFilterChange}
            placeholder={t('filesFilterPlaceholder')}
            aria-label={t('filesFilterPlaceholder')}
          />
        </InputGroup>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-1.5">
        {tree.loading ? (
          <div className="flex items-center justify-center gap-2 py-8 text-xs text-muted-foreground">
            <Spinner className="size-3.5" />
            <span>{t('filesLoading')}</span>
          </div>
        ) : tree.flatRows.length === 0 ? (
          <Empty className="h-full">
            <EmptyTitle>{t('filesEmptyTitle')}</EmptyTitle>
            <EmptyDescription>{t('filesEmptyDescription')}</EmptyDescription>
          </Empty>
        ) : (
          <div className="flex flex-col gap-0.5">
            {tree.flatRows.map(({ item, depth, isExpanded }) => (
              <WorkspaceFilesRow
                key={item.path}
                item={item}
                depth={depth}
                expanded={isExpanded}
                active={filePath === item.path}
                onClick={handleEntryClick}
              />
            ))}
            {tree.truncated ? (
              <p className="px-2 py-1 text-2xs text-muted-foreground">
                {t('filesTruncatedNotice')}
              </p>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );

  if (mode === 'file' && filePath) {
    return (
      <WorkspaceFilePreviewPane
        filePath={filePath}
        grantId={grantId}
        treeOpen={treeOpen}
        treeSlot={treePane}
        onToggleTree={handleToggleTree}
        onNavigateDirectory={handlePreviewNavigateDirectory}
        renderWebPreview={renderWebPreview}
      />
    );
  }
  return treePane;
});
