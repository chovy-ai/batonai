import { memo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { CopyButton } from '../copy-button/copy-button';

interface CodeBlockProps {
  code: string;
  language?: string;
  title?: string;
}

export const CodeBlock = memo(function CodeBlock({ code, language, title }: CodeBlockProps) {
  const [copy, setCopy] = useState<{ code: string; status: 'success' | 'error' }>();
  const status = copy?.code === code ? copy.status : undefined;
  const handleCopied = usePersistCallback(() => setCopy({ code, status: 'success' }));
  const handleCopyError = usePersistCallback(() => setCopy({ code, status: 'error' }));
  const handleReset = usePersistCallback(() => setCopy(undefined));
  const label = title ?? language ?? '代码';

  return (
    <section
      data-slot="code-block"
      aria-label={label}
      className="min-w-0 overflow-hidden rounded-lg border border-border bg-card"
    >
      <header className="flex items-center justify-between gap-3 border-b border-border px-3 py-1">
        <span className="truncate font-mono text-caption text-muted-foreground">{label}</span>
        <div className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className={
              status === 'error'
                ? 'text-caption text-destructive'
                : 'text-caption text-muted-foreground'
            }
          >
            {status === 'success' ? '已复制' : status === 'error' ? '复制失败，请手动复制' : null}
          </span>
          <CopyButton
            value={code}
            label="复制代码"
            size="icon-xs"
            onCopied={handleCopied}
            onCopyError={handleCopyError}
            onReset={handleReset}
          />
        </div>
      </header>
      <pre className="baton-scrollbar overflow-x-auto overscroll-x-contain bg-background p-3 font-mono text-caption">
        <code>{code}</code>
      </pre>
    </section>
  );
});
