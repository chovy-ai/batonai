import {
  type KeyboardEvent,
  memo,
  type ReactElement,
  type ReactNode,
  type Ref,
  useId,
  useRef,
} from 'react';
import { cn } from '../../lib/cn';
import { Kbd } from '../kbd/kbd';
import {
  type ComposerAction,
  ComposerActionButton,
  composerSubmitKeys,
} from './composer-action-button';

export type { ComposerAction } from './composer-action-button';

export interface MessageComposerProps {
  label: string;
  /** A controlled multiline editor with its own accessible name. */
  editor: ReactElement;
  attachments?: ReactNode;
  tools?: ReactNode;
  endTools?: ReactNode;
  appearance?: 'default' | 'dock';
  surfaceRef?: Ref<HTMLDivElement>;
  /** Auxiliary controls directly beneath the bordered editor surface. */
  accessory?: ReactNode;
  feedback?: ReactNode;
  submitAction: ComposerAction;
  secondaryAction?: ComposerAction;
}

function isEditable(element: Element): boolean {
  if (element instanceof HTMLTextAreaElement) {
    return !element.disabled && !element.readOnly;
  }
  return element instanceof HTMLElement && element.isContentEditable;
}

/** Presents a controlled editor and emits submit intent from the button or editor shortcut. */
export const MessageComposer = memo(function MessageComposer({
  label,
  editor,
  attachments,
  tools,
  endTools,
  appearance = 'default',
  surfaceRef,
  accessory,
  feedback,
  submitAction,
  secondaryAction,
}: MessageComposerProps) {
  const editorRef = useRef<HTMLDivElement>(null);
  const submitDescriptionId = useId();
  const secondaryDescriptionId = useId();
  const submitReason = submitAction.status !== 'ready' && submitAction.disabledReason;
  const secondaryReason = secondaryAction?.status !== 'ready' && secondaryAction?.disabledReason;
  const dock = appearance === 'dock';
  const queueAction = secondaryAction?.intent === 'send' ? secondaryAction : undefined;
  const shortcutAction = submitAction.intent === 'stop' ? queueAction : submitAction;

  function handleEditorKeyDown(event: KeyboardEvent<HTMLFieldSetElement>) {
    if (
      event.defaultPrevented ||
      !shortcutAction ||
      event.key !== 'Enter' ||
      !(event.metaKey || event.ctrlKey) ||
      event.altKey ||
      event.shiftKey ||
      event.nativeEvent.isComposing ||
      event.nativeEvent.keyCode === 229
    ) {
      return;
    }

    const target = event.target;
    const field = target instanceof Element && target.closest('textarea, [contenteditable]');
    if (!field || !editorRef.current?.contains(field) || !isEditable(field)) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    if (!event.repeat && shortcutAction.status === 'ready') {
      shortcutAction.onActivate();
    }
  }

  return (
    <fieldset
      data-slot="message-composer"
      className="grid min-w-0 gap-1.5"
      onKeyDown={handleEditorKeyDown}
    >
      <legend className={dock ? 'sr-only' : 'mb-1.5 text-label font-medium text-foreground'}>
        {label}
      </legend>
      <div data-slot="message-composer-input-group" className="min-w-0">
        <div
          ref={surfaceRef}
          data-slot="message-composer-surface"
          className={cn(
            'grid min-w-0 border text-foreground',
            dock
              ? 'gap-2 rounded-(--baton-radius-composer) border-border bg-composer px-3 pt-3 pb-2'
              : 'gap-2 rounded-md border-control bg-input p-2',
          )}
        >
          {attachments && <div className="min-w-0">{attachments}</div>}
          <div ref={editorRef} data-slot="message-composer-editor" className="min-w-0">
            {editor}
          </div>
          <div
            data-slot="message-composer-toolbar"
            className={cn(
              'flex min-w-0 justify-end',
              dock ? 'items-start pt-1.5' : 'flex-wrap items-center gap-2',
            )}
          >
            {tools && (
              <div
                className={
                  dock ? 'min-w-0 flex-1' : 'mr-auto flex min-w-0 flex-wrap items-center gap-1'
                }
              >
                {tools}
              </div>
            )}
            <div
              className={cn(
                'flex min-w-0 flex-wrap items-center justify-end gap-1.5',
                dock && 'mb-1 shrink-0 self-end',
              )}
            >
              {!dock && shortcutAction && (
                <span aria-hidden="true">
                  <Kbd keys={composerSubmitKeys} />
                </span>
              )}
              {endTools}
              {secondaryAction && (
                <ComposerActionButton
                  action={secondaryAction}
                  descriptionId={secondaryDescriptionId}
                  shortcut={secondaryAction === shortcutAction}
                />
              )}
              <ComposerActionButton
                action={submitAction}
                descriptionId={submitDescriptionId}
                primary
                iconOnly={dock}
                shortcut={submitAction === shortcutAction}
              />
            </div>
          </div>
        </div>
        {accessory}
      </div>
      {submitReason && (
        <p id={submitDescriptionId} className="text-caption text-muted-foreground">
          {submitReason}
        </p>
      )}
      {secondaryReason && (
        <p id={secondaryDescriptionId} className="text-caption text-muted-foreground">
          {secondaryReason}
        </p>
      )}
      {feedback}
    </fieldset>
  );
});
