import { createLucideIcon } from 'lucide-react';

export const SendMessage = createLucideIcon({
  name: 'send-message',
  size: 24,
  aliases: [],
  node: [
    [
      'circle',
      { key: 'circle', cx: 12, cy: 12, r: 12, fill: 'var(--baton-action-fill)', stroke: 'none' },
    ],
    ['path', { key: 'arrow', d: 'M8 12l4-4 4 4M12 8v8', stroke: 'var(--baton-action-text)' }],
  ],
});
