import { ContentEditable } from '@lexical/react/LexicalContentEditable';
import { LexicalErrorBoundary } from '@lexical/react/LexicalErrorBoundary';
import { HistoryPlugin } from '@lexical/react/LexicalHistoryPlugin';
import { PlainTextPlugin } from '@lexical/react/LexicalPlainTextPlugin';
import { memo, useLayoutEffect, useRef } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { cn } from '../../lib/cn';
import { registerComposerCommands } from './composer-editor-commands';
import type { ComposerEditorProps } from './composer-editor-types';
import { useComposerEditor } from './use-composer-editor';
import { useComposerEditorSize } from './use-composer-editor-size';

export const ComposerEditorSurface = memo(function ComposerEditorSurface(
  props: ComposerEditorProps,
) {
  const {
    ref: _ref,
    value: _value,
    readOnly,
    leadingAdornment,
    variant,
    placeholder,
    onChange: _onChange,
    onSelect: _onSelect,
    onKeyDown,
    onCompositionEnd,
    ...attributes
  } = props;
  const { editor, handle } = useComposerEditor(props);
  const fieldRef = useRef<HTMLDivElement>(null);
  const prefixRef = useRef<HTMLSpanElement>(null);
  const prefixed = leadingAdornment != null;
  const compact = variant === 'dock-compact';
  const capped = useComposerEditorSize(fieldRef, prefixRef, compact, prefixed);
  const keyDown = usePersistCallback(onKeyDown);
  const compositionEnd = usePersistCallback(() => onCompositionEnd(handle));
  useLayoutEffect(() => registerComposerCommands(editor, keyDown), [editor]);
  return (
    <div className="relative min-w-0" data-slot="composer-editor" data-capped={capped || undefined}>
      {leadingAdornment && (
        <span ref={prefixRef} className="pointer-events-none absolute -left-0.5 -top-px">
          {leadingAdornment}
        </span>
      )}
      <PlainTextPlugin
        ErrorBoundary={LexicalErrorBoundary}
        contentEditable={
          <ContentEditable
            {...attributes}
            ref={fieldRef}
            data-slot="composer-input"
            aria-readonly={readOnly || undefined}
            aria-multiline="true"
            aria-placeholder={placeholder ?? ''}
            placeholder={
              <div
                aria-hidden="true"
                data-slot="composer-placeholder"
                className="pointer-events-none absolute inset-x-0 top-0 text-prompt text-muted-foreground/76"
              >
                {placeholder}
              </div>
            }
            onCompositionEnd={compositionEnd}
            className={cn(
              'baton-scrollbar-slim relative block max-h-[204px] w-full overflow-y-auto overscroll-contain rounded-md bg-transparent text-prompt wrap-break-word whitespace-pre-wrap text-foreground caret-link outline-none focus:outline-none focus-visible:outline-none motion-safe:transition-[height] motion-safe:duration-(--baton-duration-panel) motion-safe:ease-panel [&>p]:m-0',
              compact ? 'min-h-7.5' : 'min-h-13',
              capped && 'composer-scroll-track -me-3 w-[calc(100%+12px)] pe-3',
              prefixed && '[&>p:first-child]:indent-(--baton-composer-prefix-indent)',
              'max-sm:pointer-coarse:text-prompt-touch',
            )}
          />
        }
      />
      <HistoryPlugin />
    </div>
  );
});
