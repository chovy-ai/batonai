import {
  type KeyboardEvent,
  memo,
  type ReactElement,
  type ReactNode,
  type Ref,
  type UIEvent,
  useId,
  useRef,
  useState,
} from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { cn } from '../../lib/cn';
import type { ComposerAction } from './composer-action-button';
import {
  composerSurfaceClassName,
  composerTrayClassName,
  getComposerShortcutAction,
  getDisabledReason,
  isComposerSubmitEvent,
  isEditableField,
} from './composer-surface-utils';
import { MessageComposerToolbar } from './message-composer-toolbar';

export type { ComposerAction } from './composer-action-button';

export interface MessageComposerProps {
  label: string;
  /** A controlled multiline editor with its own accessible name. */
  editor: ReactElement;
  /** Optional context strip rendered inside the outer tray above the inner editor card in dock mode. */
  header?: ReactNode;
  attachments?: ReactNode;
  tools?: ReactNode;
  endTools?: ReactNode;
  appearance?: 'default' | 'dock' | 'comment';
  compact?: boolean;
  commentSize?: 'sm' | 'md';
  /** Emphasizes the dock inner hairline ring when the draft has content. */
  active?: boolean;
  surfaceRef?: Ref<HTMLDivElement>;
  /** Auxiliary controls directly beneath the bordered editor surface. */
  accessory?: ReactNode;
  feedback?: ReactNode;
  submitAction: ComposerAction;
  secondaryAction?: ComposerAction;
}

/** Presents a controlled editor and emits submit intent from the button or editor shortcut. */
export const MessageComposer = memo(function MessageComposer({
  label,
  editor,
  header,
  attachments,
  tools,
  endTools,
  appearance = 'default',
  compact = false,
  commentSize = 'sm',
  active = false,
  surfaceRef,
  accessory,
  feedback,
  submitAction,
  secondaryAction,
}: MessageComposerProps) {
  const editorRef = useRef<HTMLDivElement>(null);
  const [editorScrolled, setEditorScrolled] = useState(false);
  const submitDescriptionId = useId();
  const secondaryDescriptionId = useId();
  const submitReason = getDisabledReason(submitAction);
  const secondaryReason = getDisabledReason(secondaryAction);
  const comment = appearance === 'comment';
  const dock = appearance !== 'default';
  const insetEditor = appearance === 'dock';
  const shortcutAction = getComposerShortcutAction(submitAction, secondaryAction);

  const handleEditorScroll = usePersistCallback((event: UIEvent<HTMLDivElement>) => {
    const target = event.target;
    if (target instanceof HTMLElement) {
      const next = target.scrollTop > 2;
      if (next !== editorScrolled) {
        setEditorScrolled(next);
      }
    }
  });

  function handleEditorKeyDown(event: KeyboardEvent<HTMLFieldSetElement>) {
    if (!shortcutAction || !isComposerSubmitEvent(event)) {
      return;
    }
    const field =
      event.target instanceof Element && event.target.closest('textarea, [contenteditable]');
    if (!field || !editorRef.current?.contains(field) || !isEditableField(field)) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    if (!event.repeat && shortcutAction.status === 'ready') {
      shortcutAction.onActivate();
    }
  }

  const hasHeader = dock && !compact && Boolean(header);
  const hasTray = insetEditor && hasHeader;
  const toolbar = (
    <MessageComposerToolbar
      dock={dock}
      comment={comment}
      inTray={false}
      compact={compact}
      tools={compact ? undefined : tools}
      endTools={endTools}
      submitAction={submitAction}
      secondaryAction={secondaryAction}
      shortcutAction={shortcutAction}
      submitDescriptionId={submitDescriptionId}
      secondaryDescriptionId={secondaryDescriptionId}
    />
  );

  return (
    <fieldset
      data-slot="message-composer"
      className={cn('grid min-w-0 gap-1.5', insetEditor && 'font-composer')}
      onKeyDown={handleEditorKeyDown}
    >
      <legend className={dock ? 'sr-only' : 'mb-1.5 text-label font-medium text-foreground'}>
        {label}
      </legend>
      <div data-slot="message-composer-input-group" className="min-w-0">
        <div
          data-slot={hasTray ? 'message-composer-tray' : undefined}
          className={composerTrayClassName(compact ? 'default' : appearance, hasHeader)}
        >
          {hasHeader && (
            <div
              data-slot="message-composer-header"
              className="flex min-h-8 min-w-0 items-center gap-1 px-1.5"
            >
              {header}
            </div>
          )}
          <div
            ref={surfaceRef}
            data-slot="message-composer-surface"
            data-active={active ? 'true' : undefined}
            className={
              compact
                ? 'baton-conversation grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-(--baton-radius-2xl) bg-composer px-3 py-2 shadow-composer-tray'
                : cn(
                    composerSurfaceClassName(dock, active),
                    insetEditor && 'rounded-(--baton-radius-conversation-input)',
                    comment && 'min-h-20.5 rounded-(--baton-radius-task-composer) px-3 pt-3 pb-2',
                    comment && commentSize === 'md' && 'min-h-21',
                  )
            }
          >
            {attachments && (
              <div className={cn('min-w-0', insetEditor && 'px-1')}>{attachments}</div>
            )}
            <div
              ref={editorRef}
              data-slot="message-composer-editor"
              className={cn('relative min-w-0', insetEditor && 'px-1')}
              onScrollCapture={dock ? handleEditorScroll : undefined}
            >
              {dock && editorScrolled && (
                <div
                  aria-hidden="true"
                  data-slot="message-composer-editor-fade"
                  className="pointer-events-none absolute inset-x-0 top-0 z-10 h-5.5 bg-gradient-to-b from-composer via-composer/65 to-transparent"
                />
              )}
              {editor}
            </div>
            {toolbar}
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
