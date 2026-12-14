import { useEffect, useMemo, useState } from 'react';
import type { IConversationService } from '../conversation/contract/conversation.interface';

export type LoadedFilePreview =
  | { readonly kind: 'text'; readonly text: string; readonly truncated?: boolean }
  | { readonly kind: 'image'; readonly url: string }
  | { readonly kind: 'html'; readonly value: string }
  | { readonly kind: 'pdf'; readonly value: ArrayBuffer; readonly name: string };

export function useWorkspaceFilePreview(
  conversation: IConversationService,
  filePath: string,
  grantId: string | undefined,
  rootLabel: string,
) {
  const [content, setContent] = useState<LoadedFilePreview | undefined>(undefined);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | undefined>(undefined);

  useEffect(() => {
    const controller = new AbortController();
    let objectUrl: string | undefined;
    setLoading(true);
    setError(undefined);

    void conversation
      .readWorkspaceFile(filePath, controller.signal, grantId)
      .then(async (preview) => {
        if (controller.signal.aborted) {
          return;
        }
        if (preview.kind === 'text') {
          setContent({ kind: 'text', text: preview.text, truncated: preview.truncated });
        } else if (preview.kind === 'html') {
          setContent({ kind: 'html', value: preview.text });
        } else if (preview.kind === 'image') {
          objectUrl = URL.createObjectURL(preview.image);
          setContent({ kind: 'image', url: objectUrl });
        } else if (preview.kind === 'pdf') {
          const buffer = await preview.document.arrayBuffer();
          if (!controller.signal.aborted) {
            setContent({
              kind: 'pdf',
              value: buffer,
              name: filePath.split('/').pop() ?? 'document.pdf',
            });
          }
        }
        setLoading(false);
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          setError(err instanceof Error ? err.message : String(err));
          setLoading(false);
        }
      });

    return () => {
      controller.abort();
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [conversation, filePath, grantId]);

  const segments = useMemo(() => {
    const parts = filePath
      .replace(/^\/+|\/+$/g, '')
      .split('/')
      .filter(Boolean);
    const items: Array<{ label: string; path: string; isFile: boolean }> = [
      { label: rootLabel, path: '', isFile: false },
    ];
    let acc = '';
    for (let i = 0; i < parts.length; i += 1) {
      const part = parts[i] ?? '';
      acc = acc ? `${acc}/${part}` : part;
      items.push({ label: part, path: acc, isFile: i === parts.length - 1 });
    }
    return items;
  }, [filePath, rootLabel]);

  const lines = useMemo(
    () => (content?.kind === 'text' ? content.text.split('\n') : []),
    [content],
  );

  return { content, loading, error, segments, lines };
}
