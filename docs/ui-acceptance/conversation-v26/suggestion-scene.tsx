import type { ComposerEditorHandle } from '@batonai/ui/components';
import { useRef, useState } from 'react';
import { commands, references } from '../../../packages/ui/browser/alignment/fixtures';
import { ComposerEditor } from '../../../packages/ui/src/components/conversation-composer/composer-editor';
import { ComposerReferenceMenu } from '../../../packages/ui/src/components/conversation-composer/composer-reference-menu';
import { ComposerSlashMenu } from '../../../packages/ui/src/components/conversation-composer/composer-slash-menu';
import { useComposerCommands } from '../../../packages/ui/src/components/conversation-composer/use-composer-commands';
import { useComposerReferences } from '../../../packages/ui/src/components/conversation-composer/use-composer-references';

export function SuggestionScene({ variant }: { variant: string }) {
  const editor = useRef<ComposerEditorHandle>(null),
    anchor = useRef<HTMLDivElement>(null);
  const [value, setValue] = useState('');
  const slash = useComposerCommands({
    editorRef: editor,
    commands,
    value,
    onValueChange: setValue,
    readOnly: false,
  });
  const reference = useComposerReferences({
    editorRef: editor,
    references,
    value,
    onValueChange: setValue,
    readOnly: false,
  });
  return (
    <main data-slot="suggestion-scene" style={{ paddingTop: 450, paddingLeft: 80 }}>
      <div ref={anchor} style={{ width: 648 }}>
        <ComposerEditor
          ref={editor}
          aria-label="Message"
          value={value}
          onChange={(editor) => setValue(editor.value)}
          onSelect={() => {}}
          onKeyDown={() => {}}
          onCompositionEnd={() => {}}
        />
      </div>
      {variant === 'slash' ? (
        <ComposerSlashMenu {...slash} open editorRef={editor} anchorRef={anchor} />
      ) : (
        <ComposerReferenceMenu
          {...reference}
          open
          hasMore
          category="files"
          editorRef={editor}
          anchorRef={anchor}
        />
      )}
    </main>
  );
}
