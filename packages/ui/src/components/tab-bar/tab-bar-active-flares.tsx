import { memo } from 'react';

/** Bottom concave corner flares that merge the active tab seamlessly into the workspace sheet. */
export const TabBarActiveFlares = memo(function TabBarActiveFlares() {
  return (
    <>
      <svg
        aria-hidden="true"
        width="10"
        height="10"
        viewBox="0 0 10 10"
        className="pointer-events-none absolute bottom-0 -left-[9px] z-20 overflow-visible"
      >
        <path d="M 0,9 Q 9,9 9,0 L 10.5,0 L 10.5,10 L 0,10 Z" fill="var(--baton-surface-canvas)" />
        <path
          d="M 0,9.5 Q 9.5,9.5 9.5,0"
          fill="none"
          stroke="var(--baton-ring-shadow-color-shell)"
          strokeWidth="0.3"
        />
      </svg>
      <svg
        aria-hidden="true"
        width="10"
        height="10"
        viewBox="0 0 10 10"
        className="pointer-events-none absolute -right-[9px] bottom-0 z-20 overflow-visible"
      >
        <path
          d="M 10,9 Q 1,9 1,0 L -0.5,0 L -0.5,10 L 10,10 Z"
          fill="var(--baton-surface-canvas)"
        />
        <path
          d="M 10,9.5 Q 0.5,9.5 0.5,0"
          fill="none"
          stroke="var(--baton-ring-shadow-color-shell)"
          strokeWidth="0.3"
        />
      </svg>
    </>
  );
});
