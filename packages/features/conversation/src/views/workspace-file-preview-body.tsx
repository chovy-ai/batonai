import { cn } from '@batonai/ui';
import { Button, Image, MarkdownContent, Spinner } from '@batonai/ui/components';
import { memo, type ReactNode } from 'react';
import type { LoadedFilePreview } from './use-workspace-file-preview';
import type { WorkspaceFileWebContent } from './workspace-file-preview-pane';

export interface WorkspaceFilePreviewBodyProps {
  readonly filePath: string;
  readonly content?: LoadedFilePreview;
  readonly lines: readonly string[];
  readonly loading: boolean;
  readonly error?: string;
  readonly isMarkdown: boolean;
  readonly markdownSource: boolean;
  readonly wordWrap: boolean;
  readonly loadingLabel: string;
  readonly lightboxLabel: string;
  readonly onOpenLightbox: () => void;
  readonly renderWebPreview?: (content: WorkspaceFileWebContent) => ReactNode;
}

export const WorkspaceFilePreviewBody = memo(function WorkspaceFilePreviewBody({
  filePath,
  content,
  lines,
  loading,
  error,
  isMarkdown,
  markdownSource,
  wordWrap,
  loadingLabel,
  lightboxLabel,
  onOpenLightbox,
  renderWebPreview,
}: WorkspaceFilePreviewBodyProps) {
  if (loading) {
    return (
      <div className="flex flex-1 items-center justify-center gap-2 text-xs text-muted-foreground">
        <Spinner className="size-4" />
        <span>{loadingLabel}</span>
      </div>
    );
  }
  if (error) {
    return <div className="p-4 text-xs text-destructive-foreground">{error}</div>;
  }
  if (content?.kind === 'text') {
    if (isMarkdown && !markdownSource) {
      return (
        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          <MarkdownContent text={content.text} />
        </div>
      );
    }
    const wrapClass = wordWrap ? 'whitespace-pre-wrap break-all' : 'whitespace-pre';
    return (
      <div className="min-h-0 flex-1 overflow-auto bg-code-background font-mono text-xs">
        <div className="min-w-max py-2">
          {lines.map((line, index) => (
            <div
              key={`${index + 1}-${line.slice(0, 10)}`}
              className="flex px-3 leading-5 hover:bg-accent/30"
            >
              <span className="mr-4 w-10 shrink-0 select-none text-right text-muted-foreground/60 tabular-nums">
                {index + 1}
              </span>
              <span className={cn('flex-1 text-code-foreground', wrapClass)}>{line || ' '}</span>
            </div>
          ))}
        </div>
      </div>
    );
  }
  if (content?.kind === 'image') {
    return (
      <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto p-6">
        <Button
          variant="ghost"
          aria-label={lightboxLabel}
          onClick={onOpenLightbox}
          className="h-auto p-2"
        >
          <Image
            src={content.url}
            alt={filePath}
            className="max-h-96 max-w-full rounded-md object-contain"
          />
        </Button>
      </div>
    );
  }
  if (content && (content.kind === 'html' || content.kind === 'pdf') && renderWebPreview) {
    return <div className="flex min-h-0 flex-1 flex-col">{renderWebPreview(content)}</div>;
  }
  return null;
});
