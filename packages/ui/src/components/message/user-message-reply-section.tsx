import { memo } from 'react';
import { AssistantCitationEmbed } from '../citation/assistant-citation-embed';
import type {
  AssistantCitation,
  ResponseContextRecord,
} from '../citation/assistant-citation-types';
import { ResponseReplyCard } from '../citation/response-reply-card';

export interface UserMessageReplySectionProps {
  readonly replyRecord?: ResponseContextRecord;
  readonly citations: readonly AssistantCitation[];
  readonly hasText: boolean;
  readonly onJumpToCitation?: (citation: AssistantCitation) => void;
}

export const UserMessageReplySection = memo(function UserMessageReplySection({
  replyRecord,
  citations,
  hasText,
  onJumpToCitation,
}: UserMessageReplySectionProps) {
  if (!replyRecord && citations.length === 0) {
    return null;
  }
  return (
    <>
      {replyRecord ? (
        <ResponseReplyCard
          record={replyRecord}
          leading
          trailing={!hasText && citations.length === 0}
          onJumpToSource={onJumpToCitation}
        />
      ) : null}
      {citations.map((citation, idx) => (
        <AssistantCitationEmbed
          key={citation.id}
          citation={citation}
          leading={idx === 0 && !replyRecord}
          trailing={idx === citations.length - 1 && !hasText}
          onJumpToSource={onJumpToCitation}
        />
      ))}
    </>
  );
});
