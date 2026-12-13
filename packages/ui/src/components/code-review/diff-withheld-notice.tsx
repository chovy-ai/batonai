import { memo } from 'react';
import { TriangleAlert } from '../../icons';

export interface DiffWithheldNoticeProps {
  readonly message: string;
}

export const DiffWithheldNotice = memo(function DiffWithheldNotice({
  message,
}: DiffWithheldNoticeProps) {
  return (
    <div className="flex items-center gap-2 bg-warning/5 px-3 py-2 text-xs text-warning-foreground">
      <TriangleAlert aria-hidden className="size-3.5 shrink-0 text-warning" />
      <span>{message}</span>
    </div>
  );
});
