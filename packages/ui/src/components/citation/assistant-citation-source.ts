import type { AssistantCitation, AssistantCitationSourceAnchor } from './assistant-citation-types';
import { resolveAssistantCitationRange } from './assistant-text-selection';

const CITATION_PULSE_DURATION_MS = 650;
const CITATION_HIGHLIGHT_HOLD_MS = 1575;
const CITATION_HIGHLIGHT_FADE_MS = 450;
const CITATION_HIGHLIGHT_OPACITY = '--assistant-citation-highlight-opacity';
const CITATION_HIGHLIGHT_PEAK = 0.45;
const PULSE_HIGHLIGHT_NAME = 'baton-assistant-citation';
const COMMENT_HIGHLIGHT_NAME = 'baton-assistant-citation-comment';

let activePulseCleanup: (() => void) | null = null;

/**
 * Keeps the cited passage highlighted with 45% primary tint while the comment popover is open.
 */
export function observeAssistantCitationCommentSource(input: {
  readonly anchor: AssistantCitationSourceAnchor;
  readonly citation: AssistantCitation;
  readonly onUnavailable: () => void;
}): () => void {
  const { source, range, viewport } = input.anchor;
  const registry = typeof CSS !== 'undefined' ? CSS.highlights : undefined;
  let highlight: Highlight | null = null;
  let stopped = false;

  const dispose = () => {
    if (stopped) {
      return;
    }
    stopped = true;
    observer.disconnect();
    if (!highlight) {
      return;
    }
    highlight.delete(range);
    if (highlight.size === 0 && registry?.get(COMMENT_HIGHLIGHT_NAME) === highlight) {
      registry.delete(COMMENT_HIGHLIGHT_NAME);
    }
    if (!registry?.has(PULSE_HIGHLIGHT_NAME) && !registry?.has(COMMENT_HIGHLIGHT_NAME)) {
      delete source.dataset.citationHighlighted;
    }
  };

  const validate = (sourceChanged: boolean): boolean => {
    if (!source.isConnected || !viewport.contains(source)) {
      dispose();
      input.onUnavailable();
      return false;
    }
    if (
      sourceChanged ||
      range.collapsed ||
      !source.contains(range.startContainer) ||
      !source.contains(range.endContainer)
    ) {
      const repaired = resolveAssistantCitationRange(source, input.citation);
      if (!repaired) {
        dispose();
        input.onUnavailable();
        return false;
      }
      range.setStart(repaired.startContainer, repaired.startOffset);
      range.setEnd(repaired.endContainer, repaired.endOffset);
    }
    return true;
  };

  const observer = new MutationObserver((records) => {
    if (stopped) {
      return;
    }
    const sourceChanged = records.some((record) => source.contains(record.target));
    validate(sourceChanged);
  });

  if (!validate(false)) {
    return dispose;
  }

  if (typeof Highlight !== 'undefined' && registry) {
    const existing = registry.get(COMMENT_HIGHLIGHT_NAME);
    highlight = existing ?? new Highlight();
    highlight.add(range);
    if (!existing) {
      registry.set(COMMENT_HIGHLIGHT_NAME, highlight);
    }
    source.dataset.citationHighlighted = 'true';
  }

  observer.observe(viewport, { childList: true, subtree: true, characterData: true });
  return dispose;
}

/**
 * Scrolls to a cited passage inside an assistant message and plays the 2-pulse primary highlight
 * animation (650ms x 1.5 pulses + 1575ms hold + 450ms fade), falling back to Selection if
 * CSS Custom Highlight API is unavailable.
 */
export function triggerAssistantCitationPulse(
  source: HTMLElement,
  citation: AssistantCitation,
  scrollContainer?: HTMLElement | null,
): boolean {
  activePulseCleanup?.();
  activePulseCleanup = null;

  const range = resolveAssistantCitationRange(source, citation);
  const rect = (range ?? source).getBoundingClientRect();

  if (scrollContainer && rect.height > 0 && scrollContainer.clientHeight > 0) {
    const scrollRect = scrollContainer.getBoundingClientRect();
    const targetTop =
      scrollContainer.scrollTop +
      rect.top -
      scrollRect.top -
      Math.min(120, scrollContainer.clientHeight / 3);
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    scrollContainer.scrollTo({
      top: Math.max(0, targetTop),
      behavior: reducedMotion ? 'auto' : 'smooth',
    });
  }

  if (!range) {
    return false;
  }

  const registry = typeof CSS !== 'undefined' ? CSS.highlights : undefined;
  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const totalMs =
    1.5 * CITATION_PULSE_DURATION_MS + CITATION_HIGHLIGHT_HOLD_MS + CITATION_HIGHLIGHT_FADE_MS;

  if (typeof Highlight !== 'undefined' && registry) {
    const highlight = new Highlight(range);
    registry.set(PULSE_HIGHLIGHT_NAME, highlight);
    source.dataset.citationHighlighted = 'true';

    let animation: Animation | null = null;
    const rootEl = source.ownerDocument.documentElement;
    if (typeof rootEl.animate === 'function' && !reducedMotion) {
      const pulseEnd = (1.5 * CITATION_PULSE_DURATION_MS) / totalMs;
      const holdEnd = (1.5 * CITATION_PULSE_DURATION_MS + CITATION_HIGHLIGHT_HOLD_MS) / totalMs;
      animation = rootEl.animate(
        [
          { [CITATION_HIGHLIGHT_OPACITY]: 0, offset: 0 },
          { [CITATION_HIGHLIGHT_OPACITY]: CITATION_HIGHLIGHT_PEAK, offset: pulseEnd / 3 },
          { [CITATION_HIGHLIGHT_OPACITY]: 0.12, offset: (pulseEnd * 2) / 3 },
          { [CITATION_HIGHLIGHT_OPACITY]: CITATION_HIGHLIGHT_PEAK, offset: pulseEnd },
          { [CITATION_HIGHLIGHT_OPACITY]: CITATION_HIGHLIGHT_PEAK, offset: holdEnd },
          { [CITATION_HIGHLIGHT_OPACITY]: 0, offset: 1 },
        ],
        { duration: totalMs, easing: 'ease-in-out', fill: 'none' },
      );
    } else {
      rootEl.style.setProperty(CITATION_HIGHLIGHT_OPACITY, String(CITATION_HIGHLIGHT_PEAK));
    }

    const cleanup = () => {
      animation?.cancel();
      rootEl.style.removeProperty(CITATION_HIGHLIGHT_OPACITY);
      if (registry.get(PULSE_HIGHLIGHT_NAME) === highlight) {
        registry.delete(PULSE_HIGHLIGHT_NAME);
      }
      delete source.dataset.citationHighlighted;
      window.clearTimeout(timer);
    };
    const timer = window.setTimeout(cleanup, totalMs + 50);
    activePulseCleanup = cleanup;
    return true;
  }

  const selection = source.ownerDocument.getSelection();
  if (selection) {
    selection.removeAllRanges();
    selection.addRange(range);
    const timer = window.setTimeout(() => {
      selection.removeAllRanges();
    }, totalMs);
    activePulseCleanup = () => {
      window.clearTimeout(timer);
      selection.removeAllRanges();
    };
  }
  return true;
}
