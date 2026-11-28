import { type ClassValue, clsx } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

// Register the type scale from tokens.css. Unregistered, tailwind-merge reads `text-caption`
// as a text color and drops it whenever a real color such as `text-muted-foreground` follows.
const twMerge = extendTailwindMerge<'ring-shadow'>({
  extend: {
    classGroups: {
      'ring-shadow': [
        'ring-shadow',
        'ring-shadow-shell',
        'ring-shadow-divider',
        'ring-shadow-divider-top',
        'ring-shadow-divider-start',
        'ring-shadow-divider-bottom',
        'ring-shadow-control',
        'ring-shadow-kbd',
        'ring-shadow-composer',
        'ring-shadow-composer-active',
        'ring-shadow-accent',
        'ring-shadow-danger',
        'ring-shadow-warning',
        'ring-shadow-info',
        'ring-shadow-working',
        'ring-shadow-draft',
        'ring-shadow-task-selection',
        'ring-shadow-task-pill',
        'ring-shadow-task-checkbox',
      ],
    },
    conflictingClassGroups: {
      'ring-shadow': ['shadow'],
      shadow: ['ring-shadow'],
    },
    theme: {
      text: [
        'task-badge',
        'task-timer',
        'task-code',
        'task-meta',
        'task-body',
        'task-chip',
        'task-property',
        'task-section',
        'task-panel-title',
        'task-detail-title',
        'micro',
        'stream-detail',
        'stream-label',
        'stream-title',
        'stream-action',
        'stream-timestamp',
        'stream-chip',
        'stream-badge',
        'stream-tag',
        'queue-count',
        'interaction',
        'compact-label',
        'meta',
        'caption',
        'label',
        'body',
        'conversation',
        'prompt',
        'prompt-touch',
        'code',
        'inline-code',
        'section',
        'title',
        'heading',
        'display',
        'welcome',
      ],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
