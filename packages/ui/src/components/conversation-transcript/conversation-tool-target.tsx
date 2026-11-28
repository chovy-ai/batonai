import { memo } from 'react';

/** Provider-owned target text; query and optional scope share the stream's native font metrics. */
export const ConversationToolTarget = memo(function ConversationToolTarget({
  target,
  query = false,
  context,
}: {
  target: string;
  query?: boolean;
  context?: string;
}) {
  return (
    <span className="inline-flex min-w-0 items-center gap-1.75 align-middle font-mono text-stream-action leading-4">
      {query ? (
        <code
          data-slot="conversation-tool-query"
          className="stream-inline-code ring-shadow-stream-code"
        >
          {target}
        </code>
      ) : (
        target
      )}
      {context && <span>{context}</span>}
    </span>
  );
});
