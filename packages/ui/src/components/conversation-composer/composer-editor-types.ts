import type { ComponentProps, ReactNode, Ref } from 'react';

/** Plain-text offsets at the composer boundary, including inline Markdown delimiters. */
export interface ComposerEditorHandle {
  readonly element: HTMLElement | null;
  readonly value: string;
  readonly selectionStart: number;
  readonly selectionEnd: number;
  focus(options?: FocusOptions): void;
  setSelectionRange(start: number, end: number): void;
}

export interface ComposerEditorProps
  extends Omit<
    ComponentProps<'div'>,
    | 'ref'
    | 'onChange'
    | 'onSelect'
    | 'onKeyDown'
    | 'onCompositionEnd'
    | 'children'
    | 'className'
    | 'style'
  > {
  readonly ref?: Ref<ComposerEditorHandle>;
  readonly value: string;
  readonly placeholder?: string;
  readonly readOnly?: boolean;
  readonly leadingAdornment?: ReactNode;
  readonly variant?: 'dock' | 'dock-compact';
  readonly onChange: (editor: ComposerEditorHandle) => void;
  readonly onSelect: (editor: ComposerEditorHandle) => void;
  readonly onKeyDown: (event: KeyboardEvent) => void;
  readonly onCompositionEnd: (editor: ComposerEditorHandle) => void;
}
