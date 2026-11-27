import {
  type ComponentProps,
  memo,
  type UIEvent,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { cn } from '../../lib/cn';
import { Textarea } from '../textarea/textarea';

/** Native editing with a non-interactive decoration layer; text, caret and IME remain owned by textarea. */
export const ComposerEditor = memo(function ComposerEditor({
  ref,
  onScroll,
  value,
  variant = 'dock',
  running = false,
  ...props
}: ComponentProps<typeof Textarea> & { running?: boolean }) {
  const editor = useRef<HTMLTextAreaElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const [capped, setCapped] = useState(false);
  const text = typeof value === 'string' ? value : '';
  useImperativeHandle(ref, () => editor.current as HTMLTextAreaElement);
  const syncScroll = usePersistCallback((event: UIEvent<HTMLTextAreaElement>) => {
    if (layer.current) {
      layer.current.scrollTop = event.currentTarget.scrollTop;
    }
    onScroll?.(event);
  });
  useLayoutEffect(() => {
    const field = editor.current;
    const mirror = content.current;
    if (!field || !mirror) {
      return;
    }
    const resize = () => {
      const lineHeight = Number.parseFloat(getComputedStyle(field).lineHeight);
      const lines = Math.max(1, Math.round(mirror.getBoundingClientRect().height / lineHeight));
      // v5 reserves breathing room as a draft grows; wrapping uses the mirror's actual width.
      const height =
        lines <= 2 ? 48 : lines <= 4 ? 48 + (lines - 2) * 22 : 92 + ((lines - 4) * 76) / 3;
      setCapped(variant === 'dock' && height >= 204);
      field.style.height = `${variant === 'dock-compact' ? Math.min(204, Math.max(30, lines * lineHeight)) : Math.min(204, Math.max(running ? 74 : 48, height))}px`;
      if (layer.current) {
        layer.current.scrollTop = field.scrollTop;
      }
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(mirror);
    return () => observer.disconnect();
  }, [variant, running]);

  const parts = text.split(
    /(@[\w./-]+|`[^`\n]+`|\b(?:min-h|max-h|field-sizing):\s*[\w-]+|\bmax-h-\d+(?: \(\d+px\))?|\b(?:overscroll-contain|PASTED)\b)/g,
  );
  return (
    <div
      className="relative min-w-0 data-capped:[--baton-leading-prompt:var(--baton-leading-prompt-max)]"
      data-slot="composer-editor"
      data-capped={capped || undefined}
    >
      <div
        ref={layer}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        <div
          ref={content}
          className={cn(
            'wrap-break-word whitespace-pre-wrap font-composer text-prompt text-foreground',
            (variant === 'dock' || variant === 'dock-compact') &&
              'max-sm:pointer-coarse:text-prompt-touch',
          )}
        >
          {parts.map((part, index) =>
            part.startsWith('@') ? (
              <span key={`${index}-${part}`} className="rounded-sm bg-accent/10 text-link">
                {part}
              </span>
            ) : /^`|^(?:min-h|max-h|field-sizing):|^max-h-\d|^(?:overscroll-contain|PASTED)$/.test(
                part,
              ) ? (
              <span key={`${index}-${part}`} className="rounded-sm bg-muted">
                {part}
              </span>
            ) : (
              part
            ),
          )}
          {text.endsWith('\n') || !text ? '\u200b' : null}
        </div>
      </div>
      <Textarea
        {...props}
        ref={editor}
        value={value}
        variant={variant}
        highlighted
        onScroll={syncScroll}
      />
    </div>
  );
});
