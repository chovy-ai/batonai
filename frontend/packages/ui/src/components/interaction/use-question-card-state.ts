import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import type { QuestionItemView } from './question-card';
import {
  buildQuestionAnswers,
  hasAllAnswers,
  hasAnswerForQuestion,
  isComposerEditorElement,
  isMacPlatform,
  resolveComposerShortcutDigit,
  shouldIgnoreDigitShortcut,
} from './question-card-helpers';

const AUTO_ADVANCE_MS = 200;

function subscribeDocumentFocus(onChange: () => void): () => void {
  if (typeof document === 'undefined') {
    return () => undefined;
  }
  document.addEventListener('focusin', onChange, true);
  document.addEventListener('focusout', onChange, true);
  return () => {
    document.removeEventListener('focusin', onChange, true);
    document.removeEventListener('focusout', onChange, true);
  };
}

function getComposerFocusedSnapshot(): boolean {
  if (typeof document === 'undefined') {
    return false;
  }
  return isComposerEditorElement(document.activeElement);
}

function resolveOptionShortcutDigit(event: globalThis.KeyboardEvent): number {
  if (event.defaultPrevented) {
    return Number.NaN;
  }
  if (isComposerEditorElement(event.target)) {
    return resolveComposerShortcutDigit(event);
  }
  if (event.metaKey || event.ctrlKey || event.altKey || shouldIgnoreDigitShortcut(event.target)) {
    return Number.NaN;
  }
  return Number.parseInt(event.key, 10);
}

export interface UseQuestionCardStateInput {
  readonly interactionId: string;
  readonly questions: readonly QuestionItemView[];
  readonly isResponding: boolean;
  readonly defaultCollapsed: boolean;
  readonly onSubmit: (interactionId: string, answers: Record<string, string[]>) => void;
  readonly onCancel: (interactionId: string) => void;
}

export function useQuestionCardState({
  interactionId,
  questions,
  isResponding,
  defaultCollapsed,
  onSubmit,
  onCancel,
}: UseQuestionCardStateInput) {
  const [stepIndex, setStepIndex] = useState(0);
  const [collapsed, setCollapsed] = useState(defaultCollapsed);
  const [selectedMap, setSelectedMap] = useState<Record<string, string[]>>({});
  const [customMap, setCustomMap] = useState<Record<string, string>>({});
  const [optimisticPick, setOptimisticPick] = useState<{ qId: string; label: string } | null>(null);
  const advanceTimerRef = useRef<number | null>(null);
  const current = questions[stepIndex];

  const clearAdvanceTimer = usePersistCallback(() => {
    if (advanceTimerRef.current !== null) {
      window.clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
  });

  useEffect(() => clearAdvanceTimer, []);

  const applyOptionSelection = usePersistCallback((label: string) => {
    if (!current || isResponding) {
      return;
    }
    clearAdvanceTimer();
    if (current.multiSelect) {
      setSelectedMap((prev) => {
        const existing = prev[current.id] ?? [];
        const next = existing.includes(label)
          ? existing.filter((item) => item !== label)
          : [...existing, label];
        return { ...prev, [current.id]: next };
      });
      return;
    }
    const nextSelected = { ...selectedMap, [current.id]: [label] };
    const nextCustom = { ...customMap, [current.id]: '' };
    setOptimisticPick({ qId: current.id, label });
    setSelectedMap(nextSelected);
    setCustomMap(nextCustom);

    const lastStep = stepIndex >= questions.length - 1;
    advanceTimerRef.current = window.setTimeout(() => {
      advanceTimerRef.current = null;
      setOptimisticPick(null);
      if (!lastStep) {
        setStepIndex((prev) => Math.min(questions.length - 1, prev + 1));
      } else if (hasAllAnswers(questions, nextSelected, nextCustom)) {
        onSubmit(interactionId, buildQuestionAnswers(questions, nextSelected, nextCustom));
      }
    }, AUTO_ADVANCE_MS);
  });

  const composerFocused = useSyncExternalStore(
    subscribeDocumentFocus,
    getComposerFocusedSnapshot,
    () => false,
  );
  const shortcutPrefix =
    composerFocused && current && !collapsed && !isResponding && current.options.length > 0
      ? isMacPlatform()
        ? '⌥'
        : 'Alt+'
      : '';

  useEffect(() => {
    if (!current || isResponding || collapsed || current.options.length === 0) {
      return;
    }
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      const digit = resolveOptionShortcutDigit(event);
      if (Number.isNaN(digit) || digit < 1 || digit > 9) {
        return;
      }
      const option = current.options[digit - 1];
      if (!option) {
        return;
      }
      event.preventDefault();
      if (!event.repeat) {
        applyOptionSelection(option.label);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [collapsed, current, isResponding]);

  const handleCustomChange = usePersistCallback((nextValue: string) => {
    if (!current) {
      return;
    }
    clearAdvanceTimer();
    setCustomMap((prev) => ({ ...prev, [current.id]: nextValue }));
    if (!current.multiSelect && nextValue.trim().length > 0) {
      setSelectedMap((prev) => ({ ...prev, [current.id]: [] }));
    }
  });
  const handlePrev = usePersistCallback(() => {
    clearAdvanceTimer();
    setStepIndex((prev) => Math.max(0, prev - 1));
  });
  const handleNext = usePersistCallback(() => {
    clearAdvanceTimer();
    setStepIndex((prev) => Math.min(questions.length - 1, prev + 1));
  });
  const handleSubmit = usePersistCallback(() => {
    clearAdvanceTimer();
    onSubmit(interactionId, buildQuestionAnswers(questions, selectedMap, customMap));
  });
  const handleCancel = usePersistCallback(() => {
    clearAdvanceTimer();
    onCancel(interactionId);
  });
  const handleOpenChange = usePersistCallback((open: boolean) => setCollapsed(!open));

  return {
    stepIndex,
    current,
    collapsed,
    shortcutPrefix,
    chosen: current ? (selectedMap[current.id] ?? []) : [],
    customValue: current ? (customMap[current.id] ?? '') : '',
    optimisticLabel:
      current && optimisticPick?.qId === current.id ? optimisticPick.label : undefined,
    isLastStep: stepIndex >= questions.length - 1,
    canProceed: current ? hasAnswerForQuestion(current, selectedMap, customMap) : false,
    canSubmit: hasAllAnswers(questions, selectedMap, customMap),
    applyOptionSelection,
    handleCustomChange,
    handlePrev,
    handleNext,
    handleSubmit,
    handleCancel,
    handleOpenChange,
  };
}
