import { describe, expect, it } from 'vitest';
import { type ComposerSendShortcut, composerKeyIntent } from './composer-surface-utils';

describe('chat submission shortcuts', () => {
  it.each([
    ['modifier_enter', false, {}, undefined],
    ['modifier_enter', false, { metaKey: true }, 'submit'],
    ['modifier_enter', false, { ctrlKey: true, shiftKey: true }, 'alternate'],
    ['enter', true, {}, 'submit'],
    ['enter', false, { shiftKey: true }, undefined],
    ['enter', false, { ctrlKey: true }, 'alternate'],
    ['single_line_enter', false, {}, 'submit'],
    ['single_line_enter', true, {}, undefined],
    ['single_line_enter', true, { metaKey: true }, 'submit'],
    ['single_line_enter', true, { ctrlKey: true, shiftKey: true }, 'alternate'],
    ['enter', false, { isComposing: true }, undefined],
    ['enter', false, { altKey: true }, undefined],
  ] satisfies [ComposerSendShortcut, boolean, KeyboardEventInit, string | undefined][])(
    'resolves %s with multiline=%s and %j to %s',
    (mode, multiline, event, intent) => {
      expect(
        composerKeyIntent(
          new KeyboardEvent('keydown', { key: 'Enter', ...event }),
          mode,
          multiline,
        ),
      ).toBe(intent);
    },
  );
});
