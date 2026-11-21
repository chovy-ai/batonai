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

  function handleEditorKeyDown(event: KeyboardEvent<HTMLFieldSetElement>) {
    if (
      event.defaultPrevented ||
      submitAction.intent === 'stop' ||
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
    if (!event.repeat && submitAction.status === 'ready') {
      submitAction.onActivate();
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
      <div
        ref={surfaceRef}
        data-slot="message-composer-surface"
        className={cn(
          'grid min-w-0 border border-border bg-card text-card-foreground',
          dock ? 'gap-1.5 rounded-xl px-2.5 pt-2.5 pb-2' : 'gap-2 rounded-lg p-2',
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
            dock ? 'items-start border-t border-border/60 pt-1.5' : 'flex-wrap items-center gap-2',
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
            {!dock && submitAction.intent !== 'stop' && (
              <span aria-hidden="true">
                <Kbd keys={composerSubmitKeys} />
              </span>
            )}
            {endTools}
            {secondaryAction && (
              <ComposerActionButton
                action={secondaryAction}
                descriptionId={secondaryDescriptionId}
              />
            )}
            <ComposerActionButton
              action={submitAction}
              descriptionId={submitDescriptionId}
              primary
              iconOnly={dock}
            />
          </div>
        </div>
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
