import { memo } from 'react';
import type { ConversationComposerProps } from './conversation-composer-types';

/** Inline editing marker; cancellation remains beside the retained queue node and on Escape. */
export const ComposerEditHeader = memo(function ComposerEditHeader(
  props: NonNullable<ConversationComposerProps['editing']>,
) {
  return (
    <span
      data-slot="composer-edit-header"
      className="baton-conversation flex h-5 min-w-16.5 items-center justify-center rounded-(--baton-radius-thumbnail) bg-accent-surface px-1.5 text-stream-chip font-semibold text-info-foreground"
    >
      {props.label}
    </span>
  );
});
