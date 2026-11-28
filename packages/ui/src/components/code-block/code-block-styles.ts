import { cn } from '../../lib/cn';

export function codeViewportStyle(
  appearance: 'card' | 'log' | 'frameless',
  numbered: boolean,
  virtual: boolean,
) {
  const numberedReply = appearance === 'frameless' && numbered;
  return cn(
    'baton-scrollbar font-mono focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring',
    numberedReply
      ? 'bg-code pt-1.5 pb-1.75 text-label leading-6.25 text-subtle-foreground'
      : 'text-code',
    !numberedReply &&
      (appearance === 'log'
        ? 'rounded-md bg-code px-2 py-1.5 leading-relaxed'
        : 'bg-code px-3 py-2'),
    numbered || virtual
      ? 'max-h-144 overflow-auto overscroll-contain'
      : 'overflow-x-auto overscroll-x-contain',
  );
}
