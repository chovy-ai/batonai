import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import {
  type AssistantCitation,
  AssistantCitationChip,
  type AssistantCitationSourceAnchor,
} from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { ISessionComposerService } from '../session-composer/contract/session-composer.interface';

export interface SessionComposerCitationChipProps {
  readonly composerKey: string;
  readonly citation: AssistantCitation;
  readonly commentOpen: boolean;
  readonly sourceAnchor?: AssistantCitationSourceAnchor;
  readonly editLabel: string;
  readonly removeLabel: string;
  readonly onJumpToSource?: (citation: AssistantCitation) => void;
  readonly onSubmit: () => void;
}

export const SessionComposerCitationChip = observer(function SessionComposerCitationChip({
  composerKey,
  citation,
  commentOpen,
  sourceAnchor,
  editLabel,
  removeLabel,
  onJumpToSource,
  onSubmit,
}: SessionComposerCitationChipProps) {
  const composers = useService(ISessionComposerService);

  const handleCommentOpenChange = usePersistCallback((open: boolean) => {
    composers.setEditingCitationId(composerKey, open ? citation.id : undefined);
  });
  const handleSaveComment = usePersistCallback((comment: string) => {
    composers.updateCitationComment(composerKey, citation.id, comment);
  });
  const handleSaveAndSend = usePersistCallback((comment: string) => {
    composers.updateCitationComment(composerKey, citation.id, comment);
    onSubmit();
  });
  const handleRemove = usePersistCallback(() => {
    composers.removeCitation(composerKey, citation.id);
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
