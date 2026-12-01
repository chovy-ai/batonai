import { memo } from 'react';
import { X } from '../../icons';
import { Button } from '../button/button';
import type { ConversationComposerProps } from './conversation-composer-types';

/** Inline editing marker with a cancel action that remains available when the queue row leaves. */
export const ComposerEditHeader = memo(function ComposerEditHeader(
  props: NonNullable<ConversationComposerProps['editing']>,
) {
  return (
    <span
      data-slot="composer-edit-header"
      className="baton-conversation flex h-5 min-w-16.5 items-center justify-center gap-1 rounded-(--baton-radius-thumbnail) bg-accent-surface px-1.5 text-stream-chip font-semibold text-info-foreground [&>button]:size-4"
    >
      {props.label}
      <Button
        size="icon-xs"
        variant="ghost"
        aria-label={props.cancelLabel}
        onClick={props.onCancel}
        disabled={props.disabled}
      >
        <X aria-hidden="true" />
      </Button>
    </span>
  );
});
