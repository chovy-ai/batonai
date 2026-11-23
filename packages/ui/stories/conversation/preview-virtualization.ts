import type { ConversationTurn } from './preview-conversation-types';

const turnScores = new WeakMap<ConversationTurn, number>();
const codeFence = /^\s*(?:```|~~~)/gm;
const tableSeparator = /^\s*\|?\s*:?-{3,}:?\s*\|\s*:?-{3,}:?/gm;

function turnScore(turn: ConversationTurn) {
  const cached = turnScores.get(turn);
  if (cached !== undefined) {
    return cached;
  }
  let score = turn.prompt ? 1 + turn.prompt.length / 1200 : 0;
  for (const part of turn.parts) {
    switch (part.kind) {
      case 'reply':
        score +=
          1 +
          part.markdown.length / 1200 +
          Math.ceil((part.markdown.match(codeFence)?.length ?? 0) / 2) * 4 +
          (part.markdown.match(tableSeparator)?.length ?? 0) * 5;
        break;
      case 'thinking':
        score += 2 + part.text.length / 1200;
        break;
      case 'tool':
        score += 2 + ((part.command?.length ?? 0) + (part.output?.length ?? 0)) / 1200;
        break;
      case 'delegation':
        score += 1;
        break;
    }
  }
  turnScores.set(turn, score);
  return score;
}

/** Enable row windowing only once a conversation has enough render work to benefit. */
export function shouldVirtualizeConversation(turns: readonly ConversationTurn[]) {
  if (turns.length < 8) {
    return false;
  }
  let total = 0;
  return (
    turns.length >= 30 ||
    turns.some((turn) => {
      const score = turnScore(turn);
      total += score;
      return score >= 24 || total >= 40;
    })
  );
}
