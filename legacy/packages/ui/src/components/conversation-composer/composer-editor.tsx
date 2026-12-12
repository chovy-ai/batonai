import { LexicalComposer } from '@lexical/react/LexicalComposer';
import { memo, useState } from 'react';
import { ComposerEditorSurface } from './composer-editor-surface';
import { $setComposerText } from './composer-editor-text';
import type { ComposerEditorProps } from './composer-editor-types';

/** Rich inline presentation with a raw Markdown boundary; Lexical owns DOM selection, undo and IME. */
export const ComposerEditor = memo(function ComposerEditor(props: ComposerEditorProps) {
  const [config] = useState(() => ({
    namespace: 'BatonAIComposer',
    editable: !props.readOnly,
    theme: { text: { code: 'composer-inline-code' } },
    editorState: () => $setComposerText(props.value),
    onError(error: Error) {
      throw error;
    },
  }));
  return (
    <LexicalComposer initialConfig={config}>
      <ComposerEditorSurface {...props} />
    </LexicalComposer>
  );
});
