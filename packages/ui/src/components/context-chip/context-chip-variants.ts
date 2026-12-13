import { cva, type VariantProps } from 'class-variance-authority';

export const contextChipVariants = cva(
  'inline-flex max-w-full items-center gap-[0.2em] rounded-sm font-medium leading-[normal] text-(--context-chip-ink) [--context-chip-ink:var(--context-chip-message-ink,var(--context-chip-accent))] [--document-icon-stroke:var(--context-chip-ink)] [&_svg]:block [&_svg]:size-[1em] [&_svg]:shrink-0 [&_svg]:self-center [button&,a&,[data-popup-open]&]:cursor-pointer focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-current disabled:cursor-default',
  {
    defaultVariants: { kind: 'neutral', shape: 'inline' },
    variants: {
      kind: {
        neutral: '[--context-chip-accent:currentColor]',
        image: '[--context-chip-accent:var(--baton-info-foreground)]',
        video: '[--context-chip-accent:var(--baton-warning-foreground)]',
        file: '[--context-chip-accent:var(--baton-info-foreground)]',
        mention: '[--context-chip-accent:var(--baton-info-foreground)]',
        terminal: '[--context-chip-accent:var(--baton-success-foreground)]',
        element: '[--context-chip-accent:var(--baton-warning-foreground)]',
        'preview-annotation': '[--context-chip-accent:var(--baton-warning-foreground)]',
        'review-comment': '[--context-chip-accent:var(--baton-pr-merged)]',
        'pull-request': '[--context-chip-accent:var(--baton-pr-merged)]',
        'pr-open': '[--context-chip-accent:var(--baton-success-foreground)]',
        'pr-draft': '[--context-chip-accent:var(--baton-muted-foreground)]',
        'pr-merged': '[--context-chip-accent:var(--baton-pr-merged)]',
        'pr-closed': '[--context-chip-accent:var(--baton-error-foreground)]',
        skill: '[--context-chip-accent:var(--baton-pr-merged)]',
        model: '[--context-chip-accent:var(--baton-warning-foreground)]',
        thread: '[--context-chip-accent:var(--baton-info-foreground)]',
        environment: '[--context-chip-accent:var(--baton-success-foreground)]',
        citation: '[--context-chip-accent:var(--baton-primary)]',
        'doc-pdf':
          '[--context-chip-accent:var(--baton-error-foreground)] [--context-chip-ink:var(--context-chip-message-ink,currentColor)] [--document-icon-stroke:var(--context-chip-message-ink,var(--context-chip-accent))] [&>svg]:text-(--document-icon-stroke)',
        'doc-word': '[--context-chip-accent:var(--baton-info-foreground)]',
        'doc-spreadsheet': '[--context-chip-accent:var(--baton-success-foreground)]',
        'doc-slides': '[--context-chip-accent:var(--baton-warning-foreground)]',
        'doc-epub': '[--context-chip-accent:var(--baton-pr-merged)]',
      },
      shape: {
        inline: '',
        bubble: 'w-64 gap-2 rounded-2xl bg-message px-3 py-2 text-sm text-message-foreground',
      },
      state: {
        unresolved: 'data-[state=unresolved]:[--context-chip-accent:currentColor]',
        invalid:
          'data-[state=invalid]:[--context-chip-accent:var(--baton-destructive-foreground)] data-[state=invalid]:[--context-chip-ink:var(--context-chip-message-ink,var(--context-chip-accent))]',
      },
    },
  },
);

export type ContextChipKind = NonNullable<VariantProps<typeof contextChipVariants>['kind']>;
export type ContextChipShape = NonNullable<VariantProps<typeof contextChipVariants>['shape']>;
export type ContextChipState = NonNullable<VariantProps<typeof contextChipVariants>['state']>;
