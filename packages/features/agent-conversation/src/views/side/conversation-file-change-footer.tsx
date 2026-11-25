import { Button } from '@batonai/ui/components';
import { Check, Copy, ExternalLink } from '@batonai/ui/icons';

interface FileChangeFooterProps {
  readonly hasEditorAction: boolean;
  readonly hasPatch: boolean;
  readonly copied: boolean;
  readonly onOpenInEditor: () => void;
  readonly onCopyPatch: () => void;
}

export function FileChangeFooter({
  hasEditorAction,
  hasPatch,
  copied,
  onOpenInEditor,
  onCopyPatch,
}: FileChangeFooterProps) {
  if (!hasEditorAction && !hasPatch) {
    return null;
  }
  return (
    <div className="flex flex-wrap items-center justify-end gap-1.5 border-t border-divider pt-2">
      {hasEditorAction && (
        <Button size="xs" variant="ghost" onClick={onOpenInEditor}>
          <ExternalLink size={12} aria-hidden="true" />
          <span>在编辑器中打开</span>
        </Button>
      )}
      {hasPatch && (
        <Button size="xs" variant="ghost" onClick={onCopyPatch}>
          {copied ? <Check size={12} aria-hidden="true" /> : <Copy size={12} aria-hidden="true" />}
          <span>{copied ? '已复制' : '复制补丁'}</span>
        </Button>
      )}
    </div>
  );
}
