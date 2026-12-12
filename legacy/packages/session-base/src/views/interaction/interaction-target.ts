export function interactionTarget(sessionKey: string, interactionId: string): string {
  return `session-interaction-${encodeURIComponent(JSON.stringify([sessionKey, interactionId]))}`;
}

export function focusInteraction(sessionKey: string, interactionId: string): void {
  requestAnimationFrame(() => {
    const target = document.getElementById(interactionTarget(sessionKey, interactionId));
    target?.focus();
  });
}
