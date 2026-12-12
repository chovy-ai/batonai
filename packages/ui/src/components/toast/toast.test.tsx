import { expect, it } from 'vitest';
import { shouldHideToastForScope } from './toast-store';

it('filters scoped toasts against the active scope key', () => {
  expect(shouldHideToastForScope(undefined, 'conv-1')).toBe(false);
  expect(shouldHideToastForScope('conv-1', 'conv-1')).toBe(false);
  expect(shouldHideToastForScope('conv-1', 'conv-2')).toBe(true);
  expect(shouldHideToastForScope('conv-1', undefined)).toBe(true);
});
