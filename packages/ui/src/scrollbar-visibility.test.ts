import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { registerScrollbarVisibility } from './scrollbar-visibility';

let container: HTMLDivElement;
let dispose: () => void;

function region() {
  const element = document.createElement('div');
  element.className = 'baton-scrollbar';
  container.append(element);
  return element;
}

function isVisible(element: Element) {
  return element.hasAttribute('data-scrollbar-active');
}

beforeEach(() => {
  vi.useFakeTimers();
  container = document.createElement('div');
  document.body.append(container);
  dispose = registerScrollbarVisibility(document);
});

afterEach(() => {
  dispose();
  container.remove();
  vi.useRealTimers();
});

describe('registerScrollbarVisibility', () => {
  it('hides each region after its own last scroll', () => {
    const first = region();
    const second = region();

    first.dispatchEvent(new WheelEvent('wheel'));
    first.dispatchEvent(new Event('scroll'));
    vi.advanceTimersByTime(400);
    first.dispatchEvent(new Event('scroll'));
    vi.advanceTimersByTime(400);
    second.dispatchEvent(new WheelEvent('wheel'));
    second.dispatchEvent(new Event('scroll'));

    expect(isVisible(first)).toBe(true);
    expect(isVisible(second)).toBe(true);
    vi.advanceTimersByTime(200);
    expect(isVisible(first)).toBe(false);
    expect(isVisible(second)).toBe(true);
    vi.advanceTimersByTime(400);
    expect(isVisible(second)).toBe(false);
  });

  it('keeps a newly positioned picker hidden and cleans up page scrolling', () => {
    const picker = region();
    container.dispatchEvent(new PointerEvent('pointerdown'));
    picker.dispatchEvent(new Event('scroll'));
    expect(isVisible(picker)).toBe(false);

    container.dispatchEvent(new KeyboardEvent('keydown', { key: 'PageDown' }));
    document.dispatchEvent(new Event('scroll'));
    expect(isVisible(document.documentElement)).toBe(true);
    dispose();
    expect(isVisible(document.documentElement)).toBe(false);
    document.dispatchEvent(new Event('scroll'));
    expect(isVisible(document.documentElement)).toBe(false);
  });
});
