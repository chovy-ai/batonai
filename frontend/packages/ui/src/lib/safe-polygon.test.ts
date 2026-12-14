import { expect, it } from 'vitest';
import { isPointInSafePolygon } from './safe-polygon';

it('detects points inside the trough, polygon, and outside regions', () => {
  const refRect = { left: 0, right: 100, top: 0, bottom: 40, width: 100, height: 40 };
  const floatingRect = { left: 0, right: 120, top: 50, bottom: 100, width: 120, height: 50 };

  expect(
    isPointInSafePolygon({
      point: { x: 50, y: 45 },
      origin: { x: 50, y: 39 },
      refRect,
      floatingRect,
      side: 'bottom',
    }),
  ).toBe('trough');

  expect(
    isPointInSafePolygon({
      point: { x: 250, y: 45 },
      origin: { x: 50, y: 39 },
      refRect,
      floatingRect,
      side: 'bottom',
    }),
  ).toBe('outside');
});
