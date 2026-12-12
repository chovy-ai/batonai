import { openPopups } from './open-popups-shared';

export function closeOpenPopups(): void {
  for (const { actionsRef } of Array.from(openPopups)) {
    actionsRef.current?.close();
  }
}
