import { memo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Folder } from '../../icons';
import { cn } from '../../lib/cn';
import {
  deriveProjectMonogram,
  deriveProjectMonogramToneClass,
} from '../conversation-details/project-favicon-helpers';
import { Image } from '../image/image';

const GRAPHEME_SEGMENTER =
  typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function'
    ? new Intl.Segmenter(undefined, { granularity: 'grapheme' })
    : undefined;

function countGraphemes(text: string): number {
  if (GRAPHEME_SEGMENTER) {
    return Array.from(GRAPHEME_SEGMENTER.segment(text)).length;
  }
  return Array.from(text).length;
}

export interface ConversationProjectIconProps {
  readonly title?: string;
  readonly iconDataUrl?: string;
  readonly className?: string;
}

export const ConversationProjectIcon = memo(function ConversationProjectIcon({
  title,
  iconDataUrl,
  className,
}: ConversationProjectIconProps) {
  const [failedUrl, setFailedUrl] = useState<string | undefined>(undefined);

  const handleError = usePersistCallback(() => {
    setFailedUrl(iconDataUrl);
  });

  if (iconDataUrl && failedUrl !== iconDataUrl) {
    return (
      <Image
        src={iconDataUrl}
        alt=""
        aria-hidden
        data-slot="project-favicon"
        onError={handleError}
        className={cn('size-4 shrink-0 rounded-sm object-contain', className)}
      />
    );
  }

  const monogram = title ? deriveProjectMonogram(title) : '';
  if (monogram) {
    const toneClass = deriveProjectMonogramToneClass(title ?? '');
    return (
      <span
        aria-hidden
        data-slot="project-monogram"
        className={cn('inline-flex size-4 shrink-0 items-center justify-center', className)}
      >
        <svg
          viewBox="0 0 16 16"
          aria-hidden="true"
          className={cn('size-full overflow-hidden rounded-sm font-mono select-none', toneClass)}
        >
          <text
            x="8"
            y="10.8"
            textAnchor="middle"
            fill="currentColor"
            className="font-mono"
            fontSize="8.25"
            fontWeight="700"
            textLength={countGraphemes(monogram) === 1 ? 6 : 12}
            lengthAdjust="spacingAndGlyphs"
            textRendering="geometricPrecision"
          >
            {monogram}
          </text>
        </svg>
      </span>
    );
  }

  return (
    <Folder
      aria-hidden
      className={cn('size-4 shrink-0 text-(--baton-sidebar-icon-color)', className)}
    />
  );
});
