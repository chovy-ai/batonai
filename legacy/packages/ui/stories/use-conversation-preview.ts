import { usePersistCallback } from '@batonai/ui';
import { useEffect, useRef, useState } from 'react';
import type { ConversationTurn } from './conversation/preview-conversation-types';
import { conversationPreviewSteps } from './conversation-preview-turns';

export function useConversationPreview(initialTurns: readonly ConversationTurn[]) {
  const [turns, setTurns] = useState(initialTurns);
  const [originalTurns, setOriginalTurns] = useState<readonly ConversationTurn[]>();
  const nextId = useRef(0);
  const timer = useRef<number | undefined>(undefined);
  const running = turns.at(-1)?.status === 'running';

  function clearTimer() {
    window.clearInterval(timer.current);
    timer.current = undefined;
  }

  useEffect(() => () => window.clearInterval(timer.current), []);

  const start = usePersistCallback((prompt: string, attachments: readonly string[]) => {
    const parts = conversationPreviewSteps[0];
    if (timer.current !== undefined || !parts) {
      return false;
    }
    const id = `preview-${++nextId.current}`;
    const submittedAt = Date.now();
    const turn: ConversationTurn = {
      id,
      prompt,
      attachments,
      parts,
      status: 'running',
      submittedAt,
      elapsedMs: 0,
    };
    setTurns((current) => [...current, turn]);

    let step = 0;
    timer.current = window.setInterval(() => {
      step += 1;
      const parts = conversationPreviewSteps[step];
      if (!parts) {
        clearTimer();
      }
      const now = Date.now();
      setTurns((current) =>
        current.map((entry) =>
          entry.id !== id || entry.status !== 'running'
            ? entry
            : {
                ...entry,
                parts: parts ?? entry.parts,
                status: parts ? 'running' : 'completed',
                elapsedMs: now - submittedAt,
                completedAt: parts ? undefined : now,
              },
        ),
      );
    }, 500);
    return true;
  });

  const stop = usePersistCallback(() => {
    clearTimer();
    const completedAt = Date.now();
    setTurns((current) =>
      current.map((turn) =>
        turn.status !== 'running'
          ? turn
          : {
              ...turn,
              status: 'interrupted',
              completedAt,
              elapsedMs:
                typeof turn.submittedAt === 'number'
                  ? completedAt - turn.submittedAt
                  : turn.elapsedMs,
              parts: turn.parts.map((part) =>
                part.kind === 'tool' && part.status === 'running'
                  ? { ...part, status: 'interrupted' }
                  : part,
              ),
            },
      ),
    );
  });

  const fork = usePersistCallback((id: string) => {
    const index = turns.findIndex((turn) => turn.id === id && turn.status === 'completed');
    if (index >= 0) {
      setOriginalTurns(originalTurns ?? turns);
      setTurns(turns.slice(0, index + 1));
    }
  });

  const returnToOriginal = usePersistCallback(() => {
    if (originalTurns && !running) {
      setTurns(originalTurns);
      setOriginalTurns(undefined);
    }
  });

  return { turns, running, start, stop, fork, inFork: !!originalTurns, returnToOriginal };
}
