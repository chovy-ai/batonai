import { Alert, PathText, Select } from '@batonai/ui/components';

export function resolveEditorPath(path: string, cwd?: string): string {
  if (path.startsWith('/') || !cwd) {
    return path;
  }
  return `${cwd.replace(/\/+$/, '')}/${path.replace(/^\/+/, '')}`;
}

export function resolvePreviewPatch(
  hasDiff: boolean | undefined,
  preview: { readonly status: string; readonly value?: { readonly diff?: string } } | undefined,
  previousPatch: string | undefined,
): string | undefined {
  return hasDiff ? (preview?.status === 'ready' ? preview.value?.diff : previousPatch) : undefined;
}

type FileChangeNoticeKey = 'changeMovedTo' | 'changeUnconfirmed' | 'changeObservedWorkspace';

export function renderFileChangeNotices(
  change: { movePath?: string; status: string; evidence?: string },
  t: (key: FileChangeNoticeKey, params?: Readonly<Record<string, string | number>>) => string,
) {
  return (
    <>
      {change.movePath && (
        <p className="text-caption">{t('changeMovedTo', { path: change.movePath })}</p>
      )}
      {change.status !== 'completed' && <Alert variant="info" title={t('changeUnconfirmed')} />}
      {change.evidence === 'workspace' && (
        <Alert variant="info" title={t('changeObservedWorkspace')} />
      )}
    </>
  );
}

export function renderFileChangeHeader({
  expanded,
  path,
  options,
  revision,
  onSelect,
  ariaLabel,
}: {
  expanded?: boolean;
  path: string;
  options: { value: string; label: string }[];
  revision: string;
  onSelect: (next: string) => void;
  ariaLabel: string;
}) {
  if (expanded && options.length <= 1) {
    return null;
  }
  return (
    <div className="flex min-w-0 items-center justify-between gap-2">
      <div className="min-w-0 flex-1">
        <PathText value={path} copyable={false} />
      </div>
      {options.length > 1 && (
        <Select
          aria-label={ariaLabel}
          size="sm"
          options={options}
          value={revision}
          onValueChange={onSelect}
        />
      )}
    </div>
  );
}
