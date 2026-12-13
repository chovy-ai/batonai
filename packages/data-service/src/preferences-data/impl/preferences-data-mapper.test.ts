import { expect, it } from 'vitest';
import { mapPreferencesData } from './preferences-data-mapper';

it('maps the source value', () => {
  expect(mapPreferencesData(42)).toBe(42);
});
