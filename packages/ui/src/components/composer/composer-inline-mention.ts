import { mergeAttributes, Node } from '@tiptap/core';
import { cn } from '../../lib/cn';
import { contextChipVariants } from '../context-chip/context-chip-variants';

export type ComposerMentionKind = 'file' | 'directory' | 'skill';

export interface ComposerMentionAttrs {
  readonly path: string;
  readonly kind: ComposerMentionKind;
}

const SVG_NS = 'http://www.w3.org/2000/svg';

function normalizeMentionKind(raw: string | null | undefined): ComposerMentionKind {
  if (raw === 'directory' || raw === 'skill') {
    return raw;
  }
  return 'file';
}

export function formatMentionDisplayLabel(path: string, kind: ComposerMentionKind): string {
  if (kind === 'skill') {
    return path;
  }
  const trimmed = path.replace(/\/+$/, '');
  const lastSlash = trimmed.lastIndexOf('/');
  return lastSlash >= 0 ? trimmed.slice(lastSlash + 1) : trimmed;
}

function buildMentionChipClass(kind: ComposerMentionKind): string {
  return cn(
    contextChipVariants({ kind: kind === 'skill' ? 'skill' : 'mention' }),
    'mx-0.5 max-w-60 gap-1 rounded-md bg-(--context-chip-accent)/10 px-1.5 py-px align-baseline text-xs select-none',
  );
}

function createMentionIcon(kind: ComposerMentionKind): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.75');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'size-3 shrink-0');

  const paths =
    kind === 'directory'
      ? [
          'M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z',
        ]
      : kind === 'skill'
        ? [
            'M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z',
          ]
        : ['M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z', 'M14 2v4a2 2 0 0 0 2 2h4'];

  for (const d of paths) {
    const pathEl = document.createElementNS(SVG_NS, 'path');
    pathEl.setAttribute('d', d);
    svg.appendChild(pathEl);
  }
  return svg;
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
          normalizeMentionKind(element.getAttribute('data-kind')),
        renderHTML: (attrs: Record<string, unknown>) => ({
          'data-kind': normalizeMentionKind(String(attrs.kind ?? 'file')),
        }),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'span[data-composer-mention="true"]' }];
  },

  renderHTML({ HTMLAttributes, node }) {
    const path = String(node.attrs.path ?? '');
    const kind = normalizeMentionKind(String(node.attrs.kind ?? 'file'));
    const prefix = kind === 'skill' ? '/' : '@';
    return [
      'span',
      mergeAttributes(HTMLAttributes, {
        'data-composer-mention': 'true',
        'data-slot': 'context-chip',
        contenteditable: 'false',
        title: `${prefix}${path}`,
        class: buildMentionChipClass(kind),
      }),
      formatMentionDisplayLabel(path, kind),
    ];
  },

  addNodeView() {
    return ({ node }) => {
      const path = String(node.attrs.path ?? '');
      const kind = normalizeMentionKind(String(node.attrs.kind ?? 'file'));
      const prefix = kind === 'skill' ? '/' : '@';

      const dom = document.createElement('span');
      dom.setAttribute('data-composer-mention', 'true');
      dom.setAttribute('data-slot', 'context-chip');
      dom.setAttribute('data-path', path);
      dom.setAttribute('data-kind', kind);
      dom.setAttribute('contenteditable', 'false');
      dom.setAttribute('spellcheck', 'false');
      dom.title = `${prefix}${path}`;
      dom.className = buildMentionChipClass(kind);

      dom.appendChild(createMentionIcon(kind));

      const label = document.createElement('span');
      label.setAttribute('data-slot', 'context-chip-label');
      label.className = 'block min-w-0 truncate';
      label.textContent = formatMentionDisplayLabel(path, kind);
      dom.appendChild(label);

      return {
        dom,
        selectNode() {
          dom.setAttribute('data-composer-chip-selected', 'true');
          dom.classList.add('ring-2', 'ring-ring');
        },
        deselectNode() {
          dom.removeAttribute('data-composer-chip-selected');
          dom.classList.remove('ring-2', 'ring-ring');
        },
      };
    };
  },

  renderText({ node }) {
    const path = String(node.attrs.path ?? '');
    const kind = normalizeMentionKind(String(node.attrs.kind ?? 'file'));
    return kind === 'skill' ? `/${path}` : `@${path}`;
  },
});
