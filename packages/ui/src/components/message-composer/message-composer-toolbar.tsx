import { memo, type ReactNode } from 'react';
import { cn } from '../../lib/cn';
import { Kbd } from '../kbd/kbd';
import {
  type ComposerAction,
  ComposerActionButton,
  composerSubmitKeys,
} from './composer-action-button';

export interface MessageComposerToolbarProps {
  readonly dock: boolean;
  readonly comment?: boolean;
  readonly compact?: boolean;
  readonly inTray?: boolean;
  readonly emptyTray?: boolean;
  readonly tools?: ReactNode;
  readonly endTools?: ReactNode;
  readonly submitAction: ComposerAction;
  readonly secondaryAction?: ComposerAction;
  readonly shortcutAction?: ComposerAction;
  readonly stopAction?: ComposerAction;
  readonly shortcutKeys?: readonly string[];
  readonly alternateKeys?: readonly string[];
  readonly submitDescriptionId: string;
  readonly secondaryDescriptionId: string;
}

export const MessageComposerToolbar = memo(function MessageComposerToolbar({
  dock,
  comment = false,
  compact,
  inTray = false,
  emptyTray = false,
  tools,
  endTools,
  submitAction,
  secondaryAction,
  shortcutAction,
  stopAction,
  shortcutKeys = composerSubmitKeys,
  alternateKeys,
  submitDescriptionId,
  secondaryDescriptionId,
}: MessageComposerToolbarProps) {
  const editing = submitAction.intent === 'save' || secondaryAction?.intent === 'save';
  return (
    <div
      data-slot="message-composer-toolbar"
      className={cn(
        'flex min-w-0 justify-end',
        dock
          ? compact
            ? 'items-center gap-1'
            : 'h-11.5 items-center gap-2'
          : 'flex-wrap items-center gap-2',
        inTray && 'pl-1.25 pr-1 pt-0',
        (emptyTray || editing) && '-translate-y-2.25',
      )}
    >
      {tools && (
        <div
          className={dock ? 'min-w-0 flex-1' : 'mr-auto flex min-w-0 flex-wrap items-center gap-1'}
        >
          {tools}
        </div>
      )}
      <div
        className={cn(
          'flex min-w-0 flex-wrap items-center justify-end gap-1.5',
          dock && 'shrink-0',
          editing && 'gap-2',
        )}
      >
        {!dock && shortcutAction && (
          <span aria-hidden="true">
            <Kbd keys={shortcutKeys} />
          </span>
        )}
        {endTools}
        {secondaryAction && (
          <ComposerActionButton
            action={secondaryAction}
            descriptionId={secondaryDescriptionId}
            pill={dock}
            shortcut={secondaryAction === shortcutAction ? shortcutKeys : alternateKeys}
          />
        )}
        {stopAction && (
          <ComposerActionButton
            action={stopAction}
            descriptionId={submitDescriptionId}
            iconOnly={dock}
          />
        )}
        <ComposerActionButton
          action={submitAction}
          descriptionId={submitDescriptionId}
          primary
          comment={comment || inTray}
          iconOnly={dock}
          shortcut={submitAction === shortcutAction ? shortcutKeys : undefined}
          alternate={alternateKeys ? secondaryAction : undefined}
          alternateShortcut={alternateKeys}
        />
      </div>
    </div>
  );
});
