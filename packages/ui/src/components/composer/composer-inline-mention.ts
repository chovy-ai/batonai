import { mergeAttributes, Node } from '@tiptap/core';

export interface ComposerMentionAttrs {
  readonly path: string;
  readonly kind: 'file' | 'directory';
}

export const ComposerInlineMention = Node.create({
  name: 'composerMention',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,

  addAttributes() {
    return {
      path: {
        default: '',
        parseHTML: (element: HTMLElement) => element.getAttribute('data-path') ?? '',
        renderHTML: (attrs: Record<string, unknown>) => ({
          'data-path': String(attrs.path ?? ''),
        }),
      },
      kind: {
        default: 'file',
        parseHTML: (element: HTMLElement) =>
          element.getAttribute('data-kind') === 'directory' ? 'directory' : 'file',
        renderHTML: (attrs: Record<string, unknown>) => ({
          'data-kind': attrs.kind === 'directory' ? 'directory' : 'file',
        }),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'span[data-composer-mention="true"]' }];
  },

  renderHTML({ HTMLAttributes, node }) {
    const path = String(node.attrs.path ?? '');
    return [
      'span',
      mergeAttributes(HTMLAttributes, {
        'data-composer-mention': 'true',
        contenteditable: 'false',
        class:
          'mx-0.5 inline-flex max-w-64 items-center gap-1 rounded-md border border-border/80 bg-muted/80 px-1.5 py-0.5 align-baseline font-mono text-xs text-foreground select-none',
      }),
      `@${path}`,
    ];
  },

  renderText({ node }) {
    return `@${String(node.attrs.path ?? '')}`;
  },
});
