import type { RefObject } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import {
  composerKeyIntent,
  composerShortcutKeys,
  getComposerShortcutAction,
} from '../message-composer/composer-surface-utils';
import type { ComposerEditorHandle } from './composer-editor-types';
import type { ConversationComposerProps } from './conversation-composer-types';

export function useComposerSubmission(
  props: ConversationComposerProps,
  editorRef: RefObject<ComposerEditorHandle | null>,
  readOnly: boolean,
) {
  const multiline = props.value.includes('\n');
  const shortcut = props.sendShortcut ?? 'modifier_enter';
  const action = getComposerShortcutAction(
    props.submitAction,
    props.secondaryAction,
    props.shortcutAction,
  );
  const alternate =
    props.sendShortcut && props.submitAction.intent !== 'stop' && props.secondaryAction !== action
      ? props.secondaryAction
      : undefined;
  const onKeyDown = usePersistCallback((event: KeyboardEvent) => {
    if (readOnly) {
      return;
    }
    const editor = editorRef.current;
    if (
      event.key === 'ArrowUp' &&
      event.altKey &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.shiftKey &&
      props.onEditLatestQueued &&
      editor?.selectionStart === 0 &&
      editor.selectionEnd === 0
    ) {
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat) {
        props.onEditLatestQueued();
      }
      return;
    }
    const intent = composerKeyIntent(event, shortcut, multiline);
    const selected = intent === 'submit' ? action : alternate;
    if (intent && selected) {
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat && selected.status === 'ready') {
        selected.onActivate();
      }
    }
  });
  return {
    onKeyDown: props.sendShortcut || props.onEditLatestQueued ? onKeyDown : undefined,
    shortcutKeys: composerShortcutKeys(shortcut, multiline),
    alternateKeys: alternate && composerShortcutKeys(shortcut, multiline, true),
  };
}
