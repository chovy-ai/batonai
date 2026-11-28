/** Reads the shared motion tier; reduced motion never starts a spatial animation. */
export function panelMotion(element: Element): KeyframeAnimationOptions | undefined {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return undefined;
  }
  const style = getComputedStyle(element);
  const value = style.getPropertyValue('--baton-duration-panel').trim();
  const duration = Number.parseFloat(value) * (value.endsWith('ms') ? 1 : 1000);
  if (!Number.isFinite(duration) || duration <= 0) {
    return undefined;
  }
  return { duration, easing: style.getPropertyValue('--baton-ease-panel').trim() || 'ease-out' };
}
