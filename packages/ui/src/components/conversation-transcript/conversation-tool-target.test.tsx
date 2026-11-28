import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it } from 'vitest';
import { ConversationToolTarget } from './conversation-tool-target';

it('keeps provider query and scope as literal text', () => {
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  try {
    act(() =>
      root.render(
        <ConversationToolTarget
          target={'<script>"quoted" & *'}
          query
          context="in packages/ui/src"
        />,
      ),
    );
    expect(host.querySelector('code')?.textContent).toBe('<script>"quoted" & *');
    expect(host.textContent).toContain('in packages/ui/src');
    expect(host.querySelector('script')).toBeNull();
    act(() => root.render(<ConversationToolTarget target="packages/ui/src/tokens.css" />));
    expect(host.textContent).toBe('packages/ui/src/tokens.css');
    expect(host.querySelector('code')).toBeNull();
  } finally {
    act(() => root.unmount());
    host.remove();
  }
});
