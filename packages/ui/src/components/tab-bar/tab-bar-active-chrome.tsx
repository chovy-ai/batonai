import { type CSSProperties, memo } from 'react';

// The flares are concave corners that hand the tab's side border over to the content
// card's top border. Each is a 10px square whose outer corner holds a transparent
// quarter circle ringed by the border color; the rest is filled with the card color.
const flareRadius = 10;

function flareStyle(side: 'left' | 'right'): CSSProperties {
  const r = flareRadius;
  const gradient = `radial-gradient(circle at top ${side}, transparent ${r - 1.2}px, var(--baton-border-subtle) ${r - 0.8}px, var(--baton-border-subtle) ${r - 0.2}px, var(--baton-surface-panel) ${r + 0.2}px)`;
  // Keep the notch truly transparent so it never paints over a neighbor's hover fill.
  const mask = `radial-gradient(circle at top ${side}, transparent ${r - 1.6}px, black ${r - 1.2}px)`;
  // Overlap the tab edge by 1px so the arc meets the side border.
  const offset = -r + 1;
  return {
    ...(side === 'left' ? { left: offset } : { right: offset }),
    backgroundImage: gradient,
    maskImage: mask,
    WebkitMaskImage: mask,
  };
}

const leftFlare = flareStyle('left');
const rightFlare = flareStyle('right');

/**
 * Chrome that merges the active tab into the content card below: a bordered cap, a
 * borderless base that covers the card's top border, and two concave flares.
 */
export const TabBarActiveChrome = memo(function TabBarActiveChrome() {
  return (
    <span aria-hidden="true" className="pointer-events-none absolute inset-0">
      <span className="absolute inset-x-0 top-0 bottom-2.5 rounded-t-lg border border-b-0 border-border bg-card bg-clip-padding" />
      <span className="absolute inset-x-0 bottom-0 h-2.5 bg-card" />
      <span className="absolute bottom-0 size-2.5 bg-background" style={leftFlare} />
      <span className="absolute bottom-0 size-2.5 bg-background" style={rightFlare} />
    </span>
  );
});
