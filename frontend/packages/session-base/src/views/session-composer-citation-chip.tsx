import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import {
  type AssistantCitation,
  AssistantCitationChip,
  type AssistantCitationSourceAnchor,
} from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { ISessionBaseService } from '../session-base/contract/session-base.interface';

export interface SessionComposerCitationChipProps {
  readonly sessionKey: string;
  readonly citation: AssistantCitation;
  readonly commentOpen: boolean;
  readonly sourceAnchor?: AssistantCitationSourceAnchor;
  readonly editLabel: string;
  readonly removeLabel: string;
  readonly onJumpToSource?: (citation: AssistantCitation) => void;
  readonly onSubmit: () => void;
}

export const SessionComposerCitationChip = observer(function SessionComposerCitationChip({
  sessionKey,
  citation,
  commentOpen,
  sourceAnchor,
  editLabel,
  removeLabel,
  onJumpToSource,
  onSubmit,
}: SessionComposerCitationChipProps) {
  const sessionBase = useService(ISessionBaseService);

  const handleCommentOpenChange = usePersistCallback((open: boolean) => {
    sessionBase.setEditingCitationId(sessionKey, open ? citation.id : undefined);
  });
  const handleSaveComment = usePersistCallback((comment: string) => {
    sessionBase.updateCitationComment(sessionKey, citation.id, comment);
  });
  const handleSaveAndSend = usePersistCallback((comment: string) => {
    sessionBase.updateCitationComment(sessionKey, citation.id, comment);
    onSubmit();
  });
  const handleRemove = usePersistCallback(() => {
    sessionBase.removeCitation(sessionKey, citation.id);
  });

  return (
    <AssistantCitationChip
      citation={citation}
      commentOpen={commentOpen}
      sourceAnchor={sourceAnchor}
      editLabel={editLabel}
      removeLabel={removeLabel}
      onJumpToSource={onJumpToSource}
      onCommentOpenChange={handleCommentOpenChange}
      onSaveComment={handleSaveComment}
      onSaveAndSend={handleSaveAndSend}
      onRemove={handleRemove}
    />
  );
});
