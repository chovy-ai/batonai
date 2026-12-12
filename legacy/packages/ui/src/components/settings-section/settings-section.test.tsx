import assert from 'node:assert/strict';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SettingsRow } from '../settings-row/settings-row';
import { Switch } from '../switch/switch';
import { SettingsSection } from './settings-section';

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe('SettingsSection', () => {
  it('renders a flat tonal card with divided settings rows and hides status when idle', () => {
    act(() =>
      root.render(
        <SettingsSection title="通用" description="个人偏好与界面行为">
          <SettingsRow label="自动检查更新" description="启动时检查新版本">
            <Switch aria-label="自动检查更新" defaultChecked />
          </SettingsRow>
        </SettingsSection>,
      ),
    );

    expect(container.querySelector('[data-slot="settings-save-status"]')).toBeNull();
    const card = container.querySelector('[data-slot="settings-section-card"]');
    assert(card, 'Expected settings card');
    expect(card.classList.contains('bg-group')).toBe(true);
    expect(card.classList.contains('inset-dividers')).toBe(true);
    expect(card.classList.contains('shadow-control')).toBe(false);
    expect(card.textContent).toContain('自动检查更新');
  });

  it('shows saving, saved, and error statuses with retry callback beside the section heading', () => {
    const onRetry = vi.fn();

    act(() =>
      root.render(
        <SettingsSection title="本地服务" saveStatus="saving">
          <SettingsRow label="监听端口">
            <span>自动</span>
          </SettingsRow>
        </SettingsSection>,
      ),
    );
    expect(container.querySelector('[data-slot="settings-save-status"]')?.textContent).toContain(
      '保存中…',
    );

    act(() =>
      root.render(
        <SettingsSection title="本地服务" saveStatus="saved">
          <SettingsRow label="监听端口">
            <span>自动</span>
          </SettingsRow>
        </SettingsSection>,
      ),
    );
    expect(container.querySelector('[data-slot="settings-save-status"]')?.textContent).toContain(
      '已保存',
    );

    act(() =>
      root.render(
        <SettingsSection title="本地服务" saveStatus="error" onRetry={onRetry}>
          <SettingsRow label="监听端口">
            <span>自动</span>
          </SettingsRow>
        </SettingsSection>,
      ),
    );
    const status = container.querySelector('[data-slot="settings-save-status"]');
    assert(status, 'Expected error save status');
    expect(status.getAttribute('role')).toBe('alert');
    expect(status.textContent).toContain('保存失败');

    const retryButton = status.querySelector('button');
    assert(retryButton, 'Expected retry button');
    act(() => retryButton.click());
    expect(onRetry).toHaveBeenCalledOnce();
  });
});
