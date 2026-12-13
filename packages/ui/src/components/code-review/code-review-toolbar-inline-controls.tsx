import { memo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Columns2, Pilcrow, Rows3, TextWrap } from '../../icons';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import { Toggle } from '../toggle/toggle';
import { ToggleGroup } from '../toggle-group/toggle-group';

const UNIFIED_VALUE = ['unified'];
const SPLIT_VALUE = ['split'];

export interface CodeReviewToolbarInlineControlsProps {
  readonly diffStyle: 'unified' | 'split';
  readonly wrapLines: boolean;
  readonly ignoreWhitespace: boolean;
  readonly whitespaceLabel: string;
  readonly diffLayoutLabel: string;
  readonly unifiedLabel: string;
  readonly splitLabel: string;
  readonly wrapLabel: string;
  readonly onDiffStyleChange: (style: 'unified' | 'split') => void;
  readonly onToggleWrap: () => void;
  readonly onToggleIgnoreWhitespace?: () => void;
}

export const CodeReviewToolbarInlineControls = memo(function CodeReviewToolbarInlineControls({
  diffStyle,
  wrapLines,
  ignoreWhitespace,
  whitespaceLabel,
  diffLayoutLabel,
  unifiedLabel,
  splitLabel,
  wrapLabel,
  onDiffStyleChange,
  onToggleWrap,
  onToggleIgnoreWhitespace,
}: CodeReviewToolbarInlineControlsProps) {
  const handleLayoutValueChange = usePersistCallback((values: string[]) => {
    const next = values[0];
    if (next === 'unified' || next === 'split') {
      onDiffStyleChange(next);
    }
  });
  const handleIgnoreWhitespacePress = usePersistCallback(() => onToggleIgnoreWhitespace?.());
  const handleWrapPress = usePersistCallback(() => onToggleWrap());

  return (
    <div className="hidden items-center gap-1 @lg:flex">
      {onToggleIgnoreWhitespace ? (
        <SharedTooltipTrigger label={whitespaceLabel}>
          <Toggle
            aria-label={whitespaceLabel}
            variant="ghost"
            size="sm"
            pressed={ignoreWhitespace}
            onPressedChange={handleIgnoreWhitespacePress}
          >
            <Pilcrow aria-hidden className="size-3.5" />
          </Toggle>
        </SharedTooltipTrigger>
      ) : null}
      <ToggleGroup
        aria-label={diffLayoutLabel}
        className="shrink-0"
        variant="segmented"
        value={diffStyle === 'split' ? SPLIT_VALUE : UNIFIED_VALUE}
        onValueChange={handleLayoutValueChange}
      >
        <Toggle aria-label={unifiedLabel} value="unified">
          <Rows3 aria-hidden className="size-3.5" />
        </Toggle>
        <Toggle aria-label={splitLabel} value="split">
          <Columns2 aria-hidden className="size-3.5" />
        </Toggle>
      </ToggleGroup>
      <SharedTooltipTrigger label={wrapLabel}>
        <Toggle
          aria-label={wrapLabel}
          variant="ghost"
          size="sm"
          pressed={wrapLines}
          onPressedChange={handleWrapPress}
        >
          <TextWrap aria-hidden className="size-3.5" />
        </Toggle>
      </SharedTooltipTrigger>
    </div>
  );
});
