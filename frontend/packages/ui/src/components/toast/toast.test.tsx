import { expect, it } from 'vitest';
import { hasVisibleToastAction, shouldHideToastForScope } from './toast-store';

it('filters scoped toasts against the active scope key', () => {
  expect(shouldHideToastForScope(undefined, 'conv-1')).toBe(false);
  expect(shouldHideToastForScope('conv-1', 'conv-1')).toBe(false);
  expect(shouldHideToastForScope('conv-1', 'conv-2')).toBe(true);
  expect(shouldHideToastForScope('conv-1', undefined)).toBe(true);
});

it('detects visible toast action props accurately', () => {
  expect(hasVisibleToastAction(undefined)).toBe(false);
  expect(hasVisibleToastAction({})).toBe(false);
  expect(hasVisibleToastAction({ children: '' })).toBe(false);
  expect(hasVisibleToastAction({ children: false })).toBe(false);
  expect(hasVisibleToastAction({ children: '重试' })).toBe(true);
});
