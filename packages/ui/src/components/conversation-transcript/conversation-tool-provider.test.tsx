import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it } from 'vitest';
import { ConversationToolDetails } from './conversation-tool-details';
import { ConversationToolProvider } from './conversation-tool-provider';

it('keeps provider identity in the tool trigger through failure and recovery', () => {
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  try {
    for (const failed of [false, true, false]) {
      act(() =>
        root.render(
          <ConversationToolDetails
            title="pull_request_read"
            titlePrefix={<ConversationToolProvider name="github" failed={failed} />}
            output="Result"
            status={failed ? 'failed' : 'completed'}
          />,
        ),
      );
      const trigger = host.querySelector('button');
      expect(trigger?.textContent).toContain('github');
      expect(trigger?.textContent).toContain('pull_request_read');
      expect(host.querySelectorAll('[data-slot="conversation-tool-provider"]')).toHaveLength(1);
    }
  } finally {
    act(() => root.unmount());
    host.remove();
  }
});
