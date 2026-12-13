import { memo, type ReactNode } from 'react';
import { File } from '../../icons';
import { Button } from '../button/button';
import { Empty } from '../empty/empty';
import { EmptyDescription } from '../empty/empty-description';
import { EmptyMedia } from '../empty/empty-media';
import { EmptyTitle } from '../empty/empty-title';
import { MarkdownContent } from '../markdown/markdown-content';
import { ScrollArea } from '../scroll-area/scroll-area';
import { Spinner } from '../spinner/spinner';
import { FileCodeViewer } from './file-code-viewer';
import { FileImagePreview } from './file-image-preview';
import type {
  FilePreviewSurfaceLabels,
  WorkspaceFilePreviewContent,
} from './workspace-files-types';

export interface FilePreviewBodyProps {
  readonly path: string;
  readonly content?: WorkspaceFilePreviewContent;
  readonly loading: boolean;
  readonly error?: string;
  readonly isMarkdown: boolean;
  readonly markdownSource: boolean;
  readonly wordWrap: boolean;
  readonly webPreviewSlot?: ReactNode;
  readonly labels: FilePreviewSurfaceLabels;
  readonly onImageClick: () => void;
  readonly onRetry?: () => void;
}

export const FilePreviewBody = memo(function FilePreviewBody({
  path,
  content,
  loading,
  error,
  isMarkdown,
  markdownSource,
  wordWrap,
  webPreviewSlot,
  labels,
  onImageClick,
  onRetry,
}: FilePreviewBodyProps) {
  if (loading) {
    return (
      <div
        role="status"
        aria-label={labels.loading}
        className="flex flex-1 items-center justify-center gap-2 text-xs text-muted-foreground"
      >
        <Spinner className="size-4" />
        <span>{labels.loading}</span>
      </div>
    );
  }
  if (error) {
    return (
      <div
        role="alert"
        className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 px-6 text-center text-xs leading-relaxed"
      >
        <div className="space-y-1.5">
          <p className="text-destructive-foreground">{error}</p>
          <p className="font-mono text-2xs text-muted-foreground break-all">{path}</p>
        </div>
        {onRetry ? (
          <Button type="button" size="xs" variant="outline" onClick={onRetry}>
            {labels.retry ?? 'Try again'}
          </Button>
        ) : null}
      </div>
    );
  }
  if (content?.kind === 'text') {
    if (isMarkdown && !markdownSource) {
      return (
        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto max-w-4xl px-6 py-5">
            <MarkdownContent text={content.text} />
          </div>
        </div>
      );
    }
    return (
      <ScrollArea radius="none" viewportTabIndex={0} className="min-h-0 flex-1 bg-code">
        <FileCodeViewer text={content.text} wordWrap={wordWrap} />
      </ScrollArea>
    );
  }
  if (content?.kind === 'image') {
    return (
      <FileImagePreview path={path} url={content.url} labels={labels} onImageClick={onImageClick} />
    );
  }
  if (content?.kind === 'binary') {
    const fileName = content.name ?? path.split('/').pop() ?? path;
    return (
      <Empty className="min-h-0 flex-1 overflow-y-auto p-6">
        <EmptyMedia variant="icon">
          <File className="size-4.5 text-muted-foreground" aria-hidden />
        </EmptyMedia>
        <EmptyTitle>{labels.binaryTitle ?? fileName}</EmptyTitle>
        <EmptyDescription>
          {content.sizeLabel
            ? `${labels.binaryDescription ?? 'Binary file cannot be previewed as text.'} (${content.sizeLabel})`
            : (labels.binaryDescription ?? 'Binary file cannot be previewed as text.')}
        </EmptyDescription>
      </Empty>
    );
  }
  return webPreviewSlot ? (
    <div className="flex min-h-0 flex-1 flex-col">{webPreviewSlot}</div>
  ) : null;
});
