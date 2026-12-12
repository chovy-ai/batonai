const STICKY_EDGE_TOLERANCE_PX = 1;

/** Computes the scrollTop that keeps a pinned sticky section heading in place when collapsed. */
export function sectionCollapseAnchorScrollTop(input: {
  readonly scrollTop: number;
  readonly viewportTop: number;
  readonly sectionTop: number;
  readonly headingTop: number;
}): number | null {
  const sectionHasScrolledPastViewport = input.sectionTop < input.viewportTop;
  const headingIsPinned = input.headingTop <= input.viewportTop + STICKY_EDGE_TOLERANCE_PX;
  if (!sectionHasScrolledPastViewport || !headingIsPinned) {
    return null;
  }
  return Math.max(0, input.scrollTop + input.sectionTop - input.viewportTop);
}

/** Bounded in-memory LRU map so tab/PR switches remember disclosure & expansion state. */
export class BoundedStateCache<V> {
  private readonly entries = new Map<string, V>();

  constructor(private readonly maxEntries = 256) {}

  get(key: string): V | undefined {
    const value = this.entries.get(key);
    if (value === undefined) {
      return undefined;
    }
    this.entries.delete(key);
    this.entries.set(key, value);
    return value;
  }

  set(key: string, value: V): void {
    if (this.entries.has(key)) {
      this.entries.delete(key);
    }
    this.entries.set(key, value);
    if (this.entries.size > this.maxEntries) {
      const oldest = this.entries.keys().next().value;
      if (oldest !== undefined) {
        this.entries.delete(oldest);
      }
    }
  }
}
