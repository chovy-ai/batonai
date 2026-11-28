import { memo } from 'react';

/** Concave 9px corners continue the tab's ring into the workspace sheet. */
export const TabBarActiveFlares = memo(function TabBarActiveFlares() {
  return (
    <>
      <span aria-hidden="true" data-side="left" className="workspace-tab-flare" />
      <span aria-hidden="true" data-side="right" className="workspace-tab-flare" />
    </>
  );
});
