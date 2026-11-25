import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Progress } from './progress';

describe('Progress', () => {
  it.each(['bar', 'ring', 'inline-ring'] as const)(
    'reports progress consistently for the %s variant',
    (variant) => {
      const container = document.createElement('div');
      container.innerHTML = renderToStaticMarkup(
        <Progress label="构建进度" max={4} value={3} variant={variant} />,
      );

      const progress = container.querySelector('[role="progressbar"]');
      expect(progress?.getAttribute('aria-label')).toBe('构建进度');
      expect(progress?.getAttribute('aria-valuenow')).toBe('3');
      expect(progress?.getAttribute('aria-valuemax')).toBe('4');
      expect(container.textContent).toContain('75%');
    },
  );

  it.each(['ring', 'inline-ring', 'icon-ring'] as const)(
    'draws a partial arc for %s',
    (variant) => {
      const container = document.createElement('div');
      container.innerHTML = renderToStaticMarkup(
        <Progress label="构建进度" value={42} variant={variant} />,
      );

      expect(container.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
      expect(container.querySelector('circle[pathLength]')?.getAttribute('stroke-dashoffset')).toBe(
        '58',
      );
    },
  );

  it('keeps accessibility values without rendering a visible label on the icon ring', () => {
    const container = document.createElement('div');
    container.innerHTML = renderToStaticMarkup(
      <Progress label="上下文" value={60} variant="icon-ring" tone="warning" />,
    );

    const progress = container.querySelector('[role="progressbar"]');
    expect(progress?.getAttribute('aria-label')).toBe('上下文');
    expect(progress?.getAttribute('aria-valuenow')).toBe('60');
    expect(container.querySelector('circle[pathLength]')?.getAttribute('data-tone')).toBe(
      'warning',
    );
    expect(container.textContent).toBe('');
  });

  it('omits the active arc when icon-ring progress is zero', () => {
    const container = document.createElement('div');
    container.innerHTML = renderToStaticMarkup(
      <Progress label="用量与额度" value={0} variant="icon-ring" tone="neutral" />,
    );

    expect(container.querySelectorAll('circle')).toHaveLength(1);
    expect(container.querySelector('circle[pathLength]')).toBeNull();
  });

  it.each(['ring', 'inline-ring'] as const)(
    'omits the numeric value for indeterminate %s',
    (variant) => {
      const container = document.createElement('div');
      container.innerHTML = renderToStaticMarkup(<Progress label="构建进度" variant={variant} />);

      const progress = container.querySelector('[role="progressbar"]');
      expect(progress?.getAttribute('data-state')).toBe('indeterminate');
      expect(progress?.hasAttribute('aria-valuenow')).toBe(false);
      expect(container.textContent).toContain('进行中…');
    },
  );
});
