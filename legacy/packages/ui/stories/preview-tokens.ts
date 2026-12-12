import { useLayoutEffect, useState } from 'react';

export function usePreviewTokens(names: readonly string[]) {
  const [snapshot, setSnapshot] = useState<{
    theme: 'light' | 'dark';
    values: Record<string, string>;
  }>({
    theme: 'light',
    values: {},
  });
  useLayoutEffect(() => {
    const root = document.documentElement;
    const read = () => {
      const style = getComputedStyle(root);
      setSnapshot({
        theme: root.dataset.theme === 'dark' ? 'dark' : 'light',
        values: Object.fromEntries(
          names.map((name) => [name, style.getPropertyValue(name).trim()]),
        ),
      });
    };
    read();
    const observer = new MutationObserver(read);
    observer.observe(root, { attributeFilter: ['data-theme'] });
    return () => observer.disconnect();
  }, [names]);
  return snapshot;
}
