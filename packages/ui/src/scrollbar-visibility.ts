const activeAttribute = 'data-scrollbar-active';
const hideDelay = 600;
const scrollKeys = new Set([
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'PageUp',
  'PageDown',
  'Home',
  'End',
  ' ',
]);

/** Reveals the native scrollbar of the scrolling region until it becomes idle. */
export function registerScrollbarVisibility(document: Document): () => void {
  const view = document.defaultView;
  if (!view) {
    return () => {};
  }

  const timers = new Map<Element, number>();
  let interaction: { target: Node; time: number } | undefined;

  const noteInteraction = (event: Event) => {
    const target = event.target === document ? document.documentElement : event.target;
    if (target instanceof view.Node) {
      interaction = { target, time: view.performance.now() };
    }
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (scrollKeys.has(event.key)) {
      noteInteraction(event);
    }
  };

  const onScroll = (event: Event) => {
    const target = event.target === document ? document.documentElement : event.target;
    if (
      !(target instanceof view.Element) ||
      (target !== document.documentElement && !target.classList.contains('baton-scrollbar')) ||
      target.getAttribute('data-scrollbar-visibility') === 'always'
    ) {
      return;
    }

    const timer = timers.get(target);
    if (timer === undefined) {
      // Putting a picker at its initial value can generate a scroll event as well.
      if (
        !interaction ||
        view.performance.now() - interaction.time > hideDelay ||
        !target.contains(interaction.target)
      ) {
        return;
      }
      target.setAttribute(activeAttribute, '');
    } else {
      view.clearTimeout(timer);
    }

    timers.set(
      target,
      view.setTimeout(() => {
        target.removeAttribute(activeAttribute);
        timers.delete(target);
      }, hideDelay),
    );
  };

  const listeners = new view.AbortController();
  const options = { capture: true, passive: true, signal: listeners.signal };
  document.addEventListener('wheel', noteInteraction, options);
  document.addEventListener('touchmove', noteInteraction, options);
  document.addEventListener('pointerdown', noteInteraction, options);
  document.addEventListener('keydown', onKeyDown, options);
  document.addEventListener('scroll', onScroll, options);

  return () => {
    listeners.abort();
    for (const [target, timer] of timers) {
      view.clearTimeout(timer);
      target.removeAttribute(activeAttribute);
    }
    timers.clear();
  };
}
