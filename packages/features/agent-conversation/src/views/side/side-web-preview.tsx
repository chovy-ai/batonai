import { usePersistCallback } from '@batonai/ui';
import { Alert, Button, PathText } from '@batonai/ui/components';
import { memo, useMemo, useState } from 'react';
import { useNativeWebPreview } from './use-native-web-preview';

export const SideWebPreview = memo(function SideWebPreview({ url }: { readonly url: string }) {
  const [attempt, setAttempt] = useState(0);
  const content = useMemo(() => ({ kind: 'web' as const, value: url }), [url]);
  const { container, error } = useNativeWebPreview(content, attempt);
  const retry = usePersistCallback(() => setAttempt((current) => current + 1));
  return (
    <section aria-label="网页预览" className="grid min-w-0 gap-2">
      <PathText value={url} />
      {error && (
        <Alert
          variant="destructive"
          title="无法打开网页"
          action={
            <Button size="xs" variant="outline" onClick={retry}>
              重试
            </Button>
          }
        >
          {error}
        </Alert>
      )}
      <div
        ref={container}
        aria-hidden="true"
        className="h-144 min-w-0 rounded-md border border-border bg-background"
      />
    </section>
  );
});
