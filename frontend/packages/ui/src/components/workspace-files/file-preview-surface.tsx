import { memo, type ReactNode, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Check, Code2, Copy, Eye, FolderTree, TextWrap } from '../../icons';
import { Button } from '../button/button';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import { Toggle } from '../toggle/toggle';
import { FileBreadcrumbs } from './file-breadcrumbs';
import { FilePreviewBody } from './file-preview-body';
import {
  type FilePreviewSurfaceLabels,
  isMarkdownFilePath,
  type WorkspaceFilePreviewContent,
} from './workspace-files-types';

export interface FilePreviewSurfaceProps {
  readonly path: string;
  readonly rootLabel: string;
  readonly content?: WorkspaceFilePreviewContent;
  readonly loading?: boolean;
  readonly error?: string;
  readonly treeOpen?: boolean;
  readonly treeSlot?: ReactNode;
  readonly webPreviewSlot?: ReactNode;
  readonly labels: FilePreviewSurfaceLabels;
  readonly onToggleTree?: () => void;
  readonly onNavigateBreadcrumb?: (path: string) => void;
  readonly onCopyPath?: (path: string) => void;
  readonly onPreviewImage?: (src: string, alt?: string) => void;
  readonly onRetry?: () => void;
}

export const FilePreviewSurface = memo(function FilePreviewSurface({
  path,
  rootLabel,
  content,
  loading = false,
  error,
  treeOpen = false,
  treeSlot,
  webPreviewSlot,
  labels,
  onToggleTree,
  onNavigateBreadcrumb,
  onCopyPath,
  onPreviewImage,
  onRetry,
}: FilePreviewSurfaceProps) {
  const [wordWrap, setWordWrap] = useState(false);
  const [markdownSource, setMarkdownSource] = useState(false);
  const [copied, setCopied] = useState(false);
  const isMarkdown = content?.kind === 'text' && isMarkdownFilePath(path);
  const showWrap = content?.kind === 'text' && (!isMarkdown || markdownSource);

  const handleCopy = usePersistCallback(() => {
    onCopyPath?.(path);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1400);
  });
  const handleNavigate = usePersistCallback((nextPath: string) => onNavigateBreadcrumb?.(nextPath));
  const handleImageClick = usePersistCallback(() => {
    if (content?.kind === 'image') {
      onPreviewImage?.(content.url, path);
    }
  });
  const mdLabel = markdownSource ? labels.previewMode : labels.sourceMode;

  return (
    <div data-slot="file-preview-surface" className="flex h-full min-h-0 flex-col bg-background">
      <div className="flex h-10 min-h-10 shrink-0 items-center justify-between gap-1.5 border-b border-border/60 bg-background px-3">
        <FileBreadcrumbs
          currentPath={path}
          rootLabel={rootLabel}
          ariaLabel={`${rootLabel} ${path} breadcrumb`}
          onNavigate={handleNavigate}
          className="min-w-0 flex-1"
        />
        <div className="flex shrink-0 items-center gap-0.5">
          {showWrap ? (
            <SharedTooltipTrigger label={labels.wordWrap} side="bottom">
              <Toggle
                variant="ghost"
                size="sm"
                pressed={wordWrap}
                aria-label={labels.wordWrap}
                onPressedChange={setWordWrap}
              >
                <TextWrap className="size-3.5" aria-hidden />
              </Toggle>
            </SharedTooltipTrigger>
          ) : null}
          {isMarkdown ? (
            <SharedTooltipTrigger label={mdLabel} side="bottom">
              <Toggle
                variant="ghost"
                size="sm"
                pressed={markdownSource}
                aria-label={mdLabel}
                onPressedChange={setMarkdownSource}
              >
                {markdownSource ? (
                  <Eye className="size-3.5" aria-hidden />
                ) : (
                  <Code2 className="size-3.5" aria-hidden />
                )}
              </Toggle>
            </SharedTooltipTrigger>
          ) : null}
          <SharedTooltipTrigger label={copied ? labels.copiedPath : labels.copyPath} side="bottom">
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={labels.copyPath}
              onClick={handleCopy}
            >
              {copied ? (
                <Check className="size-3.5 text-success-foreground" aria-hidden />
              ) : (
                <Copy className="size-3.5" aria-hidden />
              )}
            </Button>
          </SharedTooltipTrigger>
          {onToggleTree ? (
            <SharedTooltipTrigger label={labels.toggleTree} side="bottom">
              <Toggle
                variant="ghost"
                size="sm"
                pressed={treeOpen}
                aria-label={labels.toggleTree}
                onPressedChange={onToggleTree}
              >
                <FolderTree className="size-3.5" aria-hidden />
              </Toggle>
            </SharedTooltipTrigger>
          ) : null}
        </div>
      </div>

      {content?.kind === 'text' && content.truncated ? (
        <div
          role="status"
          className="shrink-0 border-b border-warning/20 bg-warning-surface px-3 py-1.5 text-2xs text-warning-foreground"
        >
          {labels.truncatedBanner}
        </div>
      ) : null}

      <div className="flex min-h-0 flex-1 overflow-hidden">
        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
          <FilePreviewBody
            path={path}
            content={content}
            loading={loading}
            error={error}
            isMarkdown={isMarkdown}
            markdownSource={markdownSource}
            wordWrap={wordWrap}
            webPreviewSlot={webPreviewSlot}
            labels={labels}
            onImageClick={handleImageClick}
            onRetry={onRetry}
          />
        </div>
        {treeOpen && treeSlot ? (
          <aside
            aria-label={rootLabel}
            className="w-60 shrink-0 border-l border-border/60 bg-background"
          >
            {treeSlot}
          </aside>
        ) : null}
      </div>
    </div>
  );
});
