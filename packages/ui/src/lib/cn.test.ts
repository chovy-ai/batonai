import { describe, expect, it } from 'vitest';
import { cn } from './cn';

describe('cn', () => {
  it('keeps type-scale sizes next to text colors', () => {
    expect(cn('text-caption text-muted-foreground')).toBe('text-caption text-muted-foreground');
    expect(cn('text-label', 'text-destructive')).toBe('text-label text-destructive');
    expect(cn('text-compact-label text-muted-foreground')).toBe(
      'text-compact-label text-muted-foreground',
    );
    expect(cn('text-interaction font-normal text-muted-foreground/75')).toBe(
      'text-interaction font-normal text-muted-foreground/75',
    );
  });

  it('still resolves conflicts within the type scale and within colors', () => {
    expect(cn('text-caption', 'text-label')).toBe('text-label');
    expect(cn('text-caption', 'text-compact-label')).toBe('text-compact-label');
    expect(cn('text-interaction', 'text-caption')).toBe('text-caption');
    expect(cn('text-foreground', 'text-muted-foreground')).toBe('text-muted-foreground');
  });

  it('preserves badge colors when a task badge overrides the default type size', () => {
    expect(cn('text-caption text-success-foreground', 'text-task-badge')).toBe(
      'text-success-foreground text-task-badge',
    );
    expect(cn('text-caption text-muted-foreground', 'text-task-badge')).toBe(
      'text-muted-foreground text-task-badge',
    );
  });

  it('replaces default badge sizes without discarding task v3 semantic colors', () => {
    for (const size of [
      'task-chip',
      'task-property',
      'task-section',
      'task-panel-title',
      'task-detail-title',
    ]) {
      expect(cn('text-[10px] text-muted-foreground', `text-${size}`)).toBe(
        `text-muted-foreground text-${size}`,
      );
      expect(cn(`text-${size}`, 'text-accent-subtle')).toBe(`text-${size} text-accent-subtle`);
    }
  });
});

it('retains conversation type sizes alongside semantic colors in either order', () => {
  for (const size of [
    'stream-detail',
    'stream-label',
    'stream-title',
    'stream-action',
    'stream-timestamp',
    'stream-chip',
    'stream-badge',
    'stream-tag',
    'queue-count',
    'welcome',
  ]) {
    expect(cn(`text-${size}`, 'text-muted-foreground')).toBe(`text-${size} text-muted-foreground`);
    expect(cn('text-link', `text-${size}`)).toBe(`text-link text-${size}`);
  }
});
