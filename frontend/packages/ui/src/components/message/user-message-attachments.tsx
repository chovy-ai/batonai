import { memo } from 'react';
import { File, Folder } from '../../icons';
import type {
  AssistantCitation,
  ResponseContextRecord,
} from '../citation/assistant-citation-types';

export interface UserMessageAttachment {
  readonly id: string;
  readonly name: string;
  readonly isImage: boolean;
  readonly url?: string;
  readonly sizeBytes?: number;
  readonly downloadable?: boolean;
}

export interface UserMessagePathRef {
  readonly path: string;
  readonly kind: 'file' | 'directory';
}

export interface UserMessageBubbleProps {
  readonly text: string;
  readonly attachments?: readonly UserMessageAttachment[];
  readonly paths?: readonly UserMessagePathRef[];
  readonly citations?: readonly AssistantCitation[];
  readonly replyRecord?: ResponseContextRecord;
  readonly cwd?: string;
  readonly steered?: boolean;
  readonly continuesSteer?: boolean;
  readonly steeredLabel?: string;
  readonly steeredTooltip?: string;
  readonly groupedWithPrevious?: boolean;
  readonly groupedWithNext?: boolean;
  readonly copyLabel?: string;
  readonly copiedLabel?: string;
  readonly expandLabel?: string;
  readonly collapseLabel?: string;
  readonly timestamp?: string;
  readonly fullTimestamp?: string;
  readonly highlighted?: boolean;
  readonly onOpenLink?: (href: string, isFile: boolean) => void;
  readonly onPreviewImage?: (src: string, alt?: string, index?: number) => void;
  readonly onOpenFile?: (file: UserMessageAttachment) => void;
  readonly onDownloadFile?: (file: UserMessageAttachment) => void;
  readonly onJumpToCitation?: (citation: AssistantCitation) => void;
  readonly onCopy?: (text: string) => void;
}

export interface UserMessageAttachmentsProps {
  readonly files: readonly UserMessageAttachment[];
  readonly paths: readonly UserMessagePathRef[];
}

export const UserMessageAttachments = memo(function UserMessageAttachments({
  files,
  paths,
}: UserMessageAttachmentsProps) {
  if (files.length === 0 && paths.length === 0) {
    return null;
  }

  return (
    <div className="mb-2 flex flex-wrap gap-1.5">
      {files.map((file) => (
        <span
          key={file.id}
          className="inline-flex items-center gap-1 rounded-md bg-background/70 px-2 py-0.5 text-2xs"
        >
          <File className="size-3 text-muted-foreground" aria-hidden />
          <span className="max-w-40 truncate">{file.name}</span>
        </span>
      ))}
      {paths.map((item) => (
        <span
          key={item.path}
          className="inline-flex items-center gap-1 rounded-md bg-background/70 px-1.5 py-0.5 font-mono text-2xs text-muted-foreground"
        >
          {item.kind === 'directory' ? (
            <Folder className="size-3" aria-hidden />
          ) : (
            <File className="size-3" aria-hidden />
          )}
          <span className="max-w-48 truncate">{item.path}</span>
        </span>
      ))}
    </div>
  );
});
