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
  composerCardClassName,
  composerTrayClassName,
  getComposerShortcutAction,
  getDisabledReason,
  submitFromEditor,
} from './composer-surface-utils';
import { MessageComposerToolbar } from './message-composer-toolbar';

export type { ComposerAction } from './composer-action-button';

export interface MessageComposerProps {
  label: string;
  /** A controlled multiline editor with its own accessible name. */
  editor: ReactElement;
  /** Optional context strip rendered inside the outer tray above the inner editor card in dock mode. */
  header?: ReactNode;
  editorHeader?: ReactNode;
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
  editorHeader,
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
  const composing = useRef(false);
  const startComposition = usePersistCallback(() => {
    composing.current = true;
  });
  const endComposition = usePersistCallback(() => {
    composing.current = false;
  });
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

  const handleEditorKeyDown = usePersistCallback((event: KeyboardEvent<HTMLFieldSetElement>) => {
    if (!composing.current) {
      submitFromEditor(event, shortcutAction, editorRef.current);
    }
  });

  const hasHeader = dock && !compact && Boolean(header);
  const hasTray = insetEditor && hasHeader;
  const toolbar = (
    <MessageComposerToolbar
      dock={dock}
      comment={comment}
      inTray={false}
      emptyTray={hasTray && !active}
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
      className={cn(
        'grid min-w-0 gap-1.5',
        insetEditor && 'baton-conversation-chrome baton-composer-surface font-composer',
      )}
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
              className="flex h-9.5 min-w-0 items-center gap-0 px-1.5 [&>button]:text-label [&>button]:gap-1.5 [&_button]:w-[calc-size(max-content,round(nearest,size,1px))] [&_button]:justify-start [&_.font-mono]:translate-y-px"
            >
              {header}
            </div>
          )}
          <div
            ref={surfaceRef}
            data-slot="message-composer-surface"
            data-active={active ? 'true' : undefined}
            className={composerCardClassName({
              compact,
              dock,
              active,
              insetEditor,
              hasTray,
              comment,
              commentSize,
            })}
          >
            {editorHeader}
            {attachments && (
              <div className={cn('min-w-0', insetEditor && 'px-1.5')}>{attachments}</div>
            )}
            <div
              ref={editorRef}
              data-slot="message-composer-editor"
              className={cn('relative min-w-0', insetEditor && 'px-2')}
              onScrollCapture={dock ? handleEditorScroll : undefined}
              onCompositionStartCapture={startComposition}
              onCompositionEndCapture={endComposition}
              onBlurCapture={endComposition}
            >
              {dock && editorScrolled && (
                <div
                  aria-hidden="true"
                  data-slot="message-composer-editor-fade"
                  className="baton-composer-scroll-fade pointer-events-none absolute -inset-x-1.5 -top-px z-10 h-4.5"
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
