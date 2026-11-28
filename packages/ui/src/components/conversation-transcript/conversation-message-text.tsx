import { type MouseEvent, memo, type ReactNode, useMemo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { FileText } from '../../icons';
import { Button } from '../button/button';

interface ConversationMessageTextProps {
  readonly text: string;
  readonly paths: readonly { readonly path: string }[];
  readonly prefix?: ReactNode;
  readonly onOpenPath: (path: string) => void;
}

/** Only paths explicitly attached to the message become links; ambiguous basenames stay text. */
export const ConversationMessageText = memo(function ConversationMessageText({
  text,
  paths,
  prefix,
  onOpenPath,
}: ConversationMessageTextProps) {
  const parts = useMemo(() => {
    const candidates = new Map<string, string[]>();
    for (const { path } of paths) {
      for (const name of new Set([path, path.split('/').at(-1) ?? path])) {
        candidates.set(name, [...(candidates.get(name) ?? []), path]);
      }
    }
    const pattern = [...candidates.keys()]
      .filter((name) => name && candidates.get(name)?.length === 1)
      .sort((a, b) => b.length - a.length)
      .map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
      .join('|');
    const result: { text: string; path?: string; key: string }[] = [];
    let offset = 0;
    if (pattern) {
      for (const match of text.matchAll(
        new RegExp(`(?<![\\w/.-])(?:${pattern})(?![\\w/-]|\\.[\\w])`, 'g'),
      )) {
        result.push({ text: text.slice(offset, match.index), key: `text:${offset}` });
        result.push({
          text: match[0],
          path: candidates.get(match[0])?.[0],
          key: `path:${match.index}`,
        });
        offset = match.index + match[0].length;
      }
    }
    result.push({ text: text.slice(offset), key: `text:${offset}` });
    return result;
  }, [text, paths]);
  const open = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const path = event.currentTarget.dataset.path;
    if (path) {
      onOpenPath(path);
    }
  });
  const link = (path: string, label: string, key = path) => (
    <Button key={key} size="inline" variant="link" data-path={path} onClick={open}>
      <FileText size={12} aria-hidden="true" className="shrink-0" />
      <span className="max-w-72 truncate font-mono text-caption font-normal">{label}</span>
    </Button>
  );
  const remaining = paths.filter(({ path }) => !parts.some((part) => part.path === path));
  return (
    <>
      {text && (
        <p
          className={
            prefix
              ? 'flex items-center gap-2.25 whitespace-pre-wrap wrap-anywhere'
              : 'whitespace-pre-wrap wrap-anywhere'
          }
        >
          {prefix}
          {parts.map((part) =>
            part.path ? (
              link(part.path, part.text, part.key)
            ) : (
              <span key={part.key}>{part.text}</span>
            ),
          )}
        </p>
      )}
      {remaining.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {remaining.map(({ path }) => link(path, path))}
        </div>
      )}
    </>
  );
});
