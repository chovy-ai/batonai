import { usePersistCallback } from '@batonai/ui';
import { Avatar, Button, Collapsible, Textarea } from '@batonai/ui/components';
import { ArrowUp } from '@batonai/ui/icons';
import { type FormEvent, type KeyboardEvent, memo, useId, useState } from 'react';

interface KanbanExampleDetailActivityProps {
  comments: readonly string[];
  readOnly: boolean;
  author: string;
  onComment: (value: string) => void;
}

export const KanbanExampleDetailActivity = memo(function KanbanExampleDetailActivity({
  comments,
  readOnly,
  author,
  onComment,
}: KanbanExampleDetailActivityProps) {
  const headingId = useId();
  const [subscribed, setSubscribed] = useState(true);
  const [draft, setDraft] = useState('');
  const toggleSubscription = usePersistCallback(() => setSubscribed((value) => !value));
  const send = usePersistCallback(() => {
    const message = draft.trim();
    if (message) {
      onComment(message);
      setDraft('');
    }
  });
  const submit = usePersistCallback((event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    send();
  });
  const keys = usePersistCallback((event: KeyboardEvent<HTMLFormElement>) => {
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      send();
    }
  });

  return (
    <section aria-labelledby={headingId} className="border-t border-border pt-8">
      <div className="flex min-h-6 items-center justify-between gap-2">
        <h2 id={headingId} className="text-section font-semibold">
          动态
        </h2>
        {!readOnly && (
          <div className="flex items-center gap-1.5">
            <Button size="xs" variant="ghost" onClick={toggleSubscription}>
              {subscribed ? '取消订阅' : '订阅'}
            </Button>
            {subscribed && (
              <Avatar name={author} fallback={Array.from(author)[0]} size="sm" decorative />
            )}
          </div>
        )}
      </div>
      <Collapsible title={`${1 + comments.length} 条动态`} appearance="plain" defaultOpen>
        <ul className="grid gap-3 px-4 pb-1">
          <li className="flex items-center gap-2 text-label text-muted-foreground">
            <Avatar name={author} fallback={Array.from(author)[0]} size="sm" decorative />
            <p>
              <span className="font-medium">{author}</span> 创建了这个任务
            </p>
          </li>
          {comments.map((message, index) => (
            <li key={`${index}:${message}`} className="flex items-start gap-2 text-label">
              <Avatar name={author} fallback={Array.from(author)[0]} size="sm" decorative />
              <div className="min-w-0 flex-1 rounded-lg border border-border px-3 py-2">
                <p className="font-medium">{author}</p>
                <p className="mt-1 wrap-break-word whitespace-pre-wrap">{message}</p>
              </div>
            </li>
          ))}
        </ul>
      </Collapsible>
      {!readOnly && (
        <form
          onSubmit={submit}
          onKeyDown={keys}
          className="mt-7 grid rounded-lg border border-border bg-card px-3 pt-2 pb-2 focus-within:border-foreground/25 [&>textarea]:resize-none"
        >
          <Textarea
            rows={1}
            variant="plain"
            aria-label="留下评论"
            placeholder="留下评论…"
            value={draft}
            onChange={(event) => setDraft(event.currentTarget.value)}
          />
          <div className="flex justify-end">
            <Button
              variant={draft.trim() ? 'default' : 'secondary'}
              size="icon-xs"
              type="submit"
              aria-label="发送评论"
              disabled={!draft.trim()}
            >
              <ArrowUp aria-hidden="true" />
            </Button>
          </div>
        </form>
      )}
    </section>
  );
});
