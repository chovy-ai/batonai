import { expect, it } from 'vitest';
import { mapConversationDraftData } from './conversation-draft-data-mapper';

it('maps the source value', () => {
  expect(mapConversationDraftData(42)).toBe(42);
});
