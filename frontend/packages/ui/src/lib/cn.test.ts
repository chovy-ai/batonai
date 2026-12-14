import { expect, it } from 'vitest';
import { cn } from './cn';

it('merges standard Tailwind utilities and keeps custom text sizes distinct from text colors', () => {
  expect(cn('px-2 py-1', 'px-4')).toBe('py-1 px-4');
  expect(cn('text-muted-foreground', 'text-2xs')).toBe('text-muted-foreground text-2xs');
  expect(cn('text-sm', 'text-3xs')).toBe('text-3xs');
  expect(cn('bg-composer-seam-below', 'bg-composer-seam-above')).toBe('bg-composer-seam-above');
});
