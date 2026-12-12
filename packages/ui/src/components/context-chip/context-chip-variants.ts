import { cva, type VariantProps } from 'class-variance-authority';

export const contextChipVariants = cva(
  'inline-flex max-w-full items-center gap-[0.2em] rounded-sm font-medium leading-[normal] text-(--context-chip-ink) [--context-chip-ink:var(--context-chip-accent)] [&_svg]:block [&_svg]:size-[1em] [&_svg]:shrink-0 [&_svg]:self-center [button&,a&,[data-popup-open]&]:cursor-pointer focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-current disabled:cursor-default',
  {
    defaultVariants: { kind: 'neutral', shape: 'inline' },
    variants: {
      kind: {
        neutral: '[--context-chip-accent:currentColor]',
        file: '[--context-chip-accent:var(--baton-info-foreground)]',
        mention: '[--context-chip-accent:var(--baton-primary)]',
        image: '[--context-chip-accent:var(--baton-success-foreground)]',
        terminal: '[--context-chip-accent:var(--baton-warning-foreground)]',
        citation: '[--context-chip-accent:var(--baton-primary)]',
        skill: '[--context-chip-accent:var(--baton-update-foreground)]',
        thread: '[--context-chip-accent:var(--baton-info-foreground)]',
      },
      shape: {
        inline: '',
        bubble: 'w-64 gap-2 rounded-2xl bg-message px-3 py-2 text-sm text-message-foreground',
      },
      state: {
        unresolved: 'data-[state=unresolved]:[--context-chip-accent:currentColor]',
        invalid: 'data-[state=invalid]:[--context-chip-accent:var(--baton-destructive-foreground)]',
      },
    },
  },
);

export type ContextChipKind = NonNullable<VariantProps<typeof contextChipVariants>['kind']>;
export type ContextChipShape = NonNullable<VariantProps<typeof contextChipVariants>['shape']>;
export type ContextChipState = NonNullable<VariantProps<typeof contextChipVariants>['state']>;
