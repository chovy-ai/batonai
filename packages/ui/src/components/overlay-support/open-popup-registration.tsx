import { memo, use, useEffect } from 'react';
import { openPopups } from './open-popups-shared';
import { PopupActionsContext } from './popup-actions-context';

export const OpenPopupRegistration = memo(function OpenPopupRegistration(): null {
  const actionsRef = use(PopupActionsContext);
  useEffect(() => {
    if (!actionsRef) {
      return;
    }
    const entry = { actionsRef };
    openPopups.add(entry);
    return () => {
      openPopups.delete(entry);
    };
  }, [actionsRef]);
  return null;
});
