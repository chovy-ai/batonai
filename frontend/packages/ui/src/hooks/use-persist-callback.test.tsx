import { act, memo, type ReactElement, useLayoutEffect, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { usePersistCallback } from './use-persist-callback';

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement('div');
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
});

describe('usePersistCallback', () => {
  it('keeps the same reference across renders and calls the latest callback', () => {
    const seen: Array<(value: number) => string> = [];
    function Probe({ prefix }: { prefix: string }): null {
      seen.push(usePersistCallback((value: number) => `${prefix}${value}`));
      return null;
    }

    act(() => root.render(<Probe prefix="a" />));
    act(() => root.render(<Probe prefix="b" />));

    expect(seen).toHaveLength(2);
    expect(seen[1]).toBe(seen[0]);
    expect(seen[0]?.(1)).toBe('b1');
  });

  it('does not re-render a memoized child when the parent re-renders', () => {
    let childRenders = 0;
    const Child = memo(function Child(_props: { onSelect: () => void }): null {
      childRenders++;
      return null;
    });
    let rerender: () => void = () => undefined;
    function Parent(): ReactElement {
      const [count, setCount] = useState(0);
      rerender = () => setCount((value) => value + 1);
      const onSelect = usePersistCallback(() => count);
      return <Child onSelect={onSelect} />;
    }

    act(() => root.render(<Parent />));
    act(() => rerender());

    expect(childRenders).toBe(1);
  });

  it("is up to date inside a child's layout effect", () => {
    const received: string[] = [];
    function Child({ onMount }: { onMount: () => string }): null {
      useLayoutEffect(() => {
        received.push(onMount());
      });
      return null;
    }
    function Parent({ label }: { label: string }): ReactElement {
      return <Child onMount={usePersistCallback(() => label)} />;
    }

    act(() => root.render(<Parent label="first" />));
    act(() => root.render(<Parent label="second" />));

    expect(received).toEqual(['first', 'second']);
  });

  it('throws when called during the first render', () => {
    function Probe(): null {
      usePersistCallback(() => undefined)();
      return null;
    }

    expect(() => act(() => root.render(<Probe />))).toThrow(/before the component mounts/);
  });
});
