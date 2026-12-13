import { describe, expect, it } from 'vitest';
import {
  applyUiPreferences,
  getTimestampFormat,
  setTimestampFormat,
  type UiAppearancePreferences,
} from './ui-preferences';

const BASE_PREFS: UiAppearancePreferences = {
  appearanceContrast: 100,
  glassOpacity: 80,
  chatWidth: 'comfortable',
  htmlPreviewWidth: 'chat',
  wordWrap: true,
  fontFamilySans: '',
  fontFamilyCode: '',
  fontSizeInterface: 16,
  fontSizePrompt: 14,
  fontSizeCode: 13,
  fontSmoothing: true,
  diffColorScheme: 'red-green',
};

describe('ui-preferences', () => {
  it('applies dataset attributes and CSS variables to root element', () => {
    const root = document.createElement('html');
    applyUiPreferences(root, {
      ...BASE_PREFS,
      chatWidth: 'wide',
      htmlPreviewWidth: 'full',
      diffColorScheme: 'blue-orange',
      wordWrap: false,
      appearanceContrast: 140,
      glassOpacity: 100,
      fontFamilySans: 'IBM Plex Sans',
      fontFamilyCode: 'JetBrains Mono',
      fontSizeInterface: 15,
      fontSizePrompt: 16,
      fontSizeCode: 14,
      fontSmoothing: false,
    });

    expect(root.dataset.chatWidth).toBe('wide');
    expect(root.dataset.htmlPreviewWidth).toBe('full');
    expect(root.dataset.diffColorScheme).toBe('blue-orange');
    expect(root.dataset.wordWrap).toBe('off');
    expect(root.style.getPropertyValue('--baton-appearance-contrast-base')).toBe('100%');
    expect(root.style.getPropertyValue('--baton-appearance-contrast-boost')).toBe('40%');
    expect(root.style.getPropertyValue('--baton-appearance-contrast-border-boost')).toBe('10%');
    expect(root.style.getPropertyValue('--baton-glass-opacity')).toBe('100%');
    expect(root.style.getPropertyValue('--baton-glass-blur')).toBe('0px');
    expect(root.style.getPropertyValue('--font-sans')).toContain('"IBM Plex Sans"');
    expect(root.style.getPropertyValue('--font-mono')).toContain('"JetBrains Mono"');
    expect(root.style.fontSize).toBe('15px');
    expect(root.style.getPropertyValue('--baton-font-size-prompt')).toBe('16px');
    expect(root.style.getPropertyValue('--baton-font-size-code')).toBe('14px');
    expect(root.style.getPropertyValue('-webkit-font-smoothing')).toBe('');

    applyUiPreferences(root, BASE_PREFS);
    expect(root.dataset.chatWidth).toBeUndefined();
    expect(root.dataset.diffColorScheme).toBeUndefined();
    expect(root.dataset.wordWrap).toBeUndefined();
    expect(root.style.getPropertyValue('--baton-glass-blur')).toBe('');
  });

  it('tracks active timestamp format', () => {
    setTimestampFormat('12-hour');
    expect(getTimestampFormat()).toBe('12-hour');
    setTimestampFormat('locale');
    expect(getTimestampFormat()).toBe('locale');
  });
});
