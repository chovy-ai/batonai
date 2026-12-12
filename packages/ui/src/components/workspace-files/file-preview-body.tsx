import { memo, type ReactNode } from 'react';
import { Image } from '../image/image';
import { MarkdownContent } from '../markdown/markdown-content';
import { ScrollArea } from '../scroll-area/scroll-area';
import { Spinner } from '../spinner/spinner';
import { FileCodeViewer } from './file-code-viewer';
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
}: FilePreviewBodyProps) {
  if (loading) {
    return (
      <div className="flex flex-1 items-center justify-center gap-2 text-xs text-muted-foreground">
        <Spinner className="size-4" />
        <span>{labels.loading}</span>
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
    return (
      <ScrollArea radius="none" viewportTabIndex={0} className="min-h-0 flex-1 bg-code-background">
        <FileCodeViewer text={content.text} wordWrap={wordWrap} />
      </ScrollArea>
    );
  }
  if (content?.kind === 'image') {
    return (
      <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto p-6">
        <button
          type="button"
          aria-label={labels.openLightbox}
          onClick={onImageClick}
          className="cursor-zoom-in rounded-lg border border-border bg-card p-2 transition-shadow hover:shadow-md"
        >
          <Image
            src={content.url}
            alt={path}
            className="max-h-96 max-w-full rounded-md object-contain"
          />
        </button>
      </div>
    );
  }
  return webPreviewSlot ? (
    <div className="flex min-h-0 flex-1 flex-col">{webPreviewSlot}</div>
  ) : null;
});
