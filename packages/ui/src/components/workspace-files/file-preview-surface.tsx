import { memo, type ReactNode, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Check, Code2, Copy, Eye, PanelLeft, WrapText } from '../../icons';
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
      <div className="flex h-9 shrink-0 items-center justify-between gap-1.5 border-b border-border/60 px-2">
        <div className="flex min-w-0 flex-1 items-center gap-1">
          {onToggleTree ? (
            <SharedTooltipTrigger label={labels.toggleTree} side="bottom">
              <Toggle
                variant="ghost"
                size="xs"
                pressed={treeOpen}
                aria-label={labels.toggleTree}
                onPressedChange={onToggleTree}
              >
                <PanelLeft className="size-3.5" aria-hidden />
              </Toggle>
            </SharedTooltipTrigger>
          ) : null}
          <FileBreadcrumbs
            currentPath={path}
            rootLabel={rootLabel}
            ariaLabel={`${rootLabel} file breadcrumb`}
            onNavigate={handleNavigate}
            className="min-w-0 flex-1"
          />
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          {isMarkdown ? (
            <SharedTooltipTrigger label={mdLabel} side="bottom">
              <Toggle
                variant="ghost"
                size="xs"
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
          {showWrap ? (
            <SharedTooltipTrigger label={labels.wordWrap} side="bottom">
              <Toggle
                variant="ghost"
                size="xs"
                pressed={wordWrap}
                aria-label={labels.wordWrap}
                onPressedChange={setWordWrap}
              >
                <WrapText className="size-3.5" aria-hidden />
              </Toggle>
            </SharedTooltipTrigger>
          ) : null}
          <SharedTooltipTrigger label={copied ? labels.copiedPath : labels.copyPath} side="bottom">
            <Button
              variant="ghost"
              size="icon-xs"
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
        </div>
      </div>

      <div className="flex min-h-0 flex-1 overflow-hidden">
        {treeOpen && treeSlot ? (
          <div className="w-56 shrink-0 border-r border-border/60">{treeSlot}</div>
        ) : null}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
          {content?.kind === 'text' && content.truncated ? (
            <div className="shrink-0 border-b border-warning/30 bg-warning/10 px-3 py-1 text-2xs text-warning-foreground">
              {labels.truncatedBanner}
            </div>
          ) : null}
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
          />
        </div>
      </div>
    </div>
  );
});
