import { cva, type VariantProps } from 'class-variance-authority';

export const contextChipVariants = cva(
  'inline-flex max-w-full items-center gap-[0.2em] rounded-sm font-medium leading-[normal] text-(--context-chip-ink) [--context-chip-ink:var(--context-chip-message-ink,var(--context-chip-accent))] [--document-icon-stroke:var(--context-chip-ink)] [&_svg]:block [&_svg]:size-[1em] [&_svg]:shrink-0 [&_svg]:self-center [button&,a&,[data-popup-open]&]:cursor-pointer focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-current disabled:cursor-default',
  {
    defaultVariants: { kind: 'neutral', shape: 'inline' },
    variants: {
      kind: {
        neutral: '[--context-chip-accent:currentColor]',
        image: '[--context-chip-accent:var(--baton-context-chip-image)]',
        video: '[--context-chip-accent:var(--baton-context-chip-video)]',
        file: '[--context-chip-accent:var(--baton-context-chip-file)]',
        mention: '[--context-chip-accent:var(--baton-context-chip-mention)]',
        terminal: '[--context-chip-accent:var(--baton-context-chip-terminal)]',
        element: '[--context-chip-accent:var(--baton-context-chip-element)]',
        'preview-annotation':
          '[--context-chip-accent:var(--baton-context-chip-preview-annotation)]',
        'review-comment': '[--context-chip-accent:var(--baton-context-chip-review-comment)]',
        'pull-request': '[--context-chip-accent:var(--baton-context-chip-pull-request)]',
        'pr-open': '[--context-chip-accent:var(--baton-context-chip-pr-open)]',
        'pr-draft': '[--context-chip-accent:var(--baton-context-chip-pr-draft)]',
        'pr-merged': '[--context-chip-accent:var(--baton-context-chip-pr-merged)]',
        'pr-closed': '[--context-chip-accent:var(--baton-context-chip-pr-closed)]',
        skill: '[--context-chip-accent:var(--baton-context-chip-skill)]',
        model: '[--context-chip-accent:var(--baton-context-chip-model)]',
        thread: '[--context-chip-accent:var(--baton-context-chip-thread)]',
        environment: '[--context-chip-accent:var(--baton-context-chip-environment)]',
        citation: '[--context-chip-accent:var(--baton-context-chip-citation)]',
        'doc-pdf':
          '[--context-chip-accent:var(--baton-context-chip-doc-pdf)] [--context-chip-ink:var(--context-chip-message-ink,currentColor)] [--document-icon-stroke:var(--context-chip-message-ink,var(--context-chip-accent))]',
        'doc-word': '[--context-chip-accent:var(--baton-context-chip-doc-word)]',
        'doc-spreadsheet': '[--context-chip-accent:var(--baton-context-chip-doc-spreadsheet)]',
        'doc-slides': '[--context-chip-accent:var(--baton-context-chip-doc-slides)]',
        'doc-epub': '[--context-chip-accent:var(--baton-context-chip-doc-epub)]',
      },
      shape: {
        inline: '',
        bubble: 'w-64 gap-2 rounded-2xl bg-message px-3 py-2 text-sm text-message-foreground',
      },
      state: {
        unresolved: 'data-[state=unresolved]:[--context-chip-accent:currentColor]',
        invalid:
          'data-[state=invalid]:[--context-chip-accent:var(--baton-context-chip-invalid,var(--baton-destructive-foreground))] data-[state=invalid]:[--context-chip-ink:var(--context-chip-message-ink,var(--context-chip-accent))]',
      },
    },
  },
);

export type ContextChipKind = NonNullable<VariantProps<typeof contextChipVariants>['kind']>;
export type ContextChipShape = NonNullable<VariantProps<typeof contextChipVariants>['shape']>;
export type ContextChipState = NonNullable<VariantProps<typeof contextChipVariants>['state']>;
