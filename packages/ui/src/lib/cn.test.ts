import { describe, expect, it } from 'vitest';
import { cn } from './cn';

describe('cn', () => {
  it('keeps type-scale sizes next to text colors', () => {
    expect(cn('text-caption text-muted-foreground')).toBe('text-caption text-muted-foreground');
    expect(cn('text-label', 'text-destructive')).toBe('text-label text-destructive');
  });

  it('still resolves conflicts within the type scale and within colors', () => {
    expect(cn('text-caption', 'text-label')).toBe('text-label');
    expect(cn('text-foreground', 'text-muted-foreground')).toBe('text-muted-foreground');
  });
});
