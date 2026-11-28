import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { $getSelection, SKIP_DOM_SELECTION_TAG, SKIP_SCROLL_INTO_VIEW_TAG } from 'lexical';
import { useImperativeHandle, useLayoutEffect, useMemo, useRef } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { $composerSelection, $setComposerSelection } from './composer-editor-selection';
import { $composerTextMap, $setComposerText } from './composer-editor-text';
import type { ComposerEditorHandle, ComposerEditorProps } from './composer-editor-types';

const controlledUpdate = 'composer-controlled-value';

/** Adapts Lexical selection to the raw Markdown offsets used by draft and autocomplete callers. */
export function useComposerEditor(props: ComposerEditorProps) {
  const [editor] = useLexicalComposerContext();
  const snapshot = useRef({
    value: props.value,
    start: props.value.length,
    end: props.value.length,
  });
  const handle = useMemo<ComposerEditorHandle>(
    () => ({
      get element() {
        return editor.getRootElement();
      },
      get value() {
        return snapshot.current.value;
      },
      get selectionStart() {
        return snapshot.current.start;
      },
      get selectionEnd() {
        return snapshot.current.end;
      },
      focus(options) {
        editor.getRootElement()?.focus(options);
        editor.update(
          () => {
            if (!$getSelection()) {
              $setComposerSelection(snapshot.current.end, snapshot.current.end);
            }
          },
          { tag: SKIP_SCROLL_INTO_VIEW_TAG },
        );
      },
      setSelectionRange(start, end) {
        snapshot.current.start = start;
        snapshot.current.end = end;
        const focused = editor.getRootElement() === document.activeElement;
        editor.update(() => $setComposerSelection(start, end), {
          discrete: true,
          tag: focused ? SKIP_SCROLL_INTO_VIEW_TAG : SKIP_DOM_SELECTION_TAG,
        });
      },
    }),
    [editor],
  );
  useImperativeHandle(props.ref, () => handle, [handle]);
  const publish = usePersistCallback((changed: boolean) => {
    if (changed) {
      props.onChange(handle);
    }
    props.onSelect(handle);
  });
  useLayoutEffect(
    () =>
      editor.registerUpdateListener(({ editorState, tags }) => {
        editorState.read(() => {
          const map = $composerTextMap();
          const selection = $composerSelection(map);
          const changed = snapshot.current.value !== map.value;
          snapshot.current = {
            value: map.value,
            start: selection?.start ?? snapshot.current.start,
            end: selection?.end ?? snapshot.current.end,
          };
          if (!tags.has(controlledUpdate)) {
            publish(changed);
          }
        });
      }),
    [editor],
  );
  useLayoutEffect(() => {
    if (props.value === snapshot.current.value) {
      return;
    }
    const focused = editor.getRootElement() === document.activeElement;
    editor.update(
      () => {
        $setComposerText(props.value);
        if (focused) {
          $setComposerSelection(snapshot.current.start, snapshot.current.end);
        }
      },
      { discrete: true, tag: [controlledUpdate, ...(focused ? [] : [SKIP_DOM_SELECTION_TAG])] },
    );
  }, [editor, props.value]);
  useLayoutEffect(() => editor.setEditable(!props.readOnly), [editor, props.readOnly]);
  return { editor, handle };
}
