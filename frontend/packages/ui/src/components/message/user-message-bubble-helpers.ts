import { cn } from '../../lib/cn';
import type {
  AssistantCitation,
  ResponseContextRecord,
} from '../citation/assistant-citation-types';
import type { UserMessageAttachment, UserMessagePathRef } from './user-message-attachments';

export interface UserBubbleLayout {
  readonly hasBubbleContent: boolean;
  readonly mediaAboveText: boolean;
  readonly filesAboveText: boolean;
  readonly floatActions: boolean;
  readonly mediaCornerClass: string;
  readonly firstFileCornerClass: string | undefined;
  readonly lastFileCornerClass: string | undefined;
  readonly bubbleCornerClass: string;
}

export function computeUserBubbleLayout(input: {
  readonly trimmed: string;
  readonly imageCount: number;
  readonly fileCount: number;
  readonly replyRecord?: ResponseContextRecord;
  readonly citations: readonly AssistantCitation[];
  readonly paths: readonly UserMessagePathRef[];
  readonly groupedWithPrevious: boolean;
  readonly groupedWithNext: boolean;
}): UserBubbleLayout {
  const {
    trimmed,
    imageCount,
    fileCount,
    replyRecord,
    citations,
    paths,
    groupedWithPrevious,
    groupedWithNext,
  } = input;
  const hasBubbleContent = Boolean(
    trimmed || replyRecord || citations.length > 0 || paths.length > 0,
  );
  const mediaAboveText = imageCount > 0 && (hasBubbleContent || fileCount > 0);
  const filesAboveText = fileCount > 0 && hasBubbleContent;

  return {
    hasBubbleContent,
    mediaAboveText,
    filesAboveText,
    floatActions: groupedWithNext && hasBubbleContent,
    mediaCornerClass: cn(
      groupedWithPrevious && 'rounded-tr-md after:rounded-tr-md',
      (mediaAboveText || groupedWithNext) && 'rounded-br-md after:rounded-br-md',
    ),
    firstFileCornerClass: mediaAboveText || groupedWithPrevious ? 'rounded-tr-md' : undefined,
    lastFileCornerClass: filesAboveText || groupedWithNext ? 'rounded-br-md' : undefined,
    bubbleCornerClass: cn(
      (mediaAboveText || filesAboveText || groupedWithPrevious) && 'rounded-tr-md',
      groupedWithNext && 'rounded-br-md',
    ),
  };
}

export function splitUserAttachments(attachments: readonly UserMessageAttachment[]) {
  const images: Array<{ id: string; name: string; url: string }> = [];
  const files: UserMessageAttachment[] = [];
  for (const item of attachments) {
    if (item.isImage && item.url) {
      images.push({ id: item.id, name: item.name, url: item.url });
    } else {
      files.push(item);
    }
  }
  return { images, files };
}
