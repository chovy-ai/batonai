import { expect, it } from 'vitest';
import { createHarness } from '../../test-support/conversation-fixture.test';

it('keeps shared session state in session-base', () => {
  const h = createHarness();
  expect(h.service.list).toBeDefined();
  h.dispose();
});
