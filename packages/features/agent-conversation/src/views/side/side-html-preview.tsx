import { usePersistCallback } from '@batonai/ui';
import { Alert, Button, CodeBlock } from '@batonai/ui/components';
import { memo, useMemo, useState } from 'react';
import { useNativeWebPreview } from './use-native-web-preview';

interface Props {
  readonly source: string;
  readonly active: boolean;
  readonly line?: number;
}

export const SideHtmlPreview = memo(function SideHtmlPreview({ source, active, line }: Props) {
  const [showSource, setShowSource] = useState(line !== undefined);
  const toggle = usePersistCallback(() => setShowSource((value) => !value));
  const exceedsLimit = new Blob([source]).size > 1024 * 1024;
  const visible = active && !showSource && !exceedsLimit;
  const content = useMemo(() => ({ kind: 'html' as const, value: source }), [source]);
  const { container, error } = useNativeWebPreview(content, 0, visible);
  return (
    <div className="grid min-w-0 gap-2">
      {!exceedsLimit && (
        <div>
          <Button size="xs" variant="outline" onClick={toggle}>
            {showSource ? '查看网页' : '查看源码'}
          </Button>
        </div>
      )}
      {exceedsLimit && <Alert variant="info" title="页面过大，仅显示源码" />}
      {(showSource || exceedsLimit) && (
        <CodeBlock code={source} language="html" highlightLine={line} />
      )}
      {visible && (
        <>
          {error && (
            <Alert variant="destructive" title="无法打开 HTML">
              {error}
            </Alert>
          )}
          <div
            ref={container}
            aria-hidden="true"
            className="h-144 min-w-0 rounded-md border border-border bg-background"
          />
        </>
      )}
    </div>
  );
});
