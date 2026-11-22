import { expect, it } from 'vitest';
import { mapConversationPresentationData } from './conversation-presentation-data-mapper';

it('maps the source value', () => {
  expect(mapConversationPresentationData(42)).toBe(42);
});
