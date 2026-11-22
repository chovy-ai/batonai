import { Button, Spinner } from '@batonai/ui/components';
import { ConversationTurnDirectory } from './conversation-turn-directory';

interface ConversationHistoryToolbarProps {
  readonly conversationId: string;
  readonly hasTurns: boolean;
  readonly loading: boolean;
  readonly error?: string;
  readonly onLocate: (index: number, turnId: string) => void;
  readonly onEarlier?: () => void;
  readonly onLater?: () => void;
  readonly onLatest?: () => void;
}

export function ConversationHistoryToolbar({
  conversationId,
  hasTurns,
  loading,
  error,
  onLocate,
  onEarlier,
  onLater,
  onLatest,
}: ConversationHistoryToolbarProps) {
  if (!hasTurns && !onEarlier && !error) {
    return null;
  }
  return (
    <div className="flex flex-wrap items-center justify-center gap-2 px-3 py-1.5">
      {error && (
        <span role="alert" className="text-caption text-destructive">
          {error}
        </span>
      )}
      {hasTurns && (
        <ConversationTurnDirectory conversationId={conversationId} onLocate={onLocate} />
      )}
      {onEarlier && (
        <Button
          variant="ghost"
          size="sm"
          onClick={onEarlier}
          disabled={loading}
          aria-busy={loading || undefined}
        >
          {loading && <Spinner size="sm" />}
          {error ? '重试加载' : '加载较早的消息'}
        </Button>
      )}
      {onLater && (
        <Button variant="ghost" size="sm" onClick={onLater} disabled={loading}>
          加载较新的消息
        </Button>
      )}
      {onLatest && (
        <Button variant="ghost" size="sm" onClick={onLatest}>
          回到最新回合
        </Button>
      )}
    </div>
  );
}
