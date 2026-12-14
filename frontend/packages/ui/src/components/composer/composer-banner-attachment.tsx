import { type ComponentProps, memo } from 'react';
import { cn } from '../../lib/cn';
import { COMPOSER_BANNER_ATTACHMENT_CLASS } from './composer-banner-styles';

export type ComposerBannerAttachmentProps = ComponentProps<'div'>;

export const ComposerBannerAttachment = memo(function ComposerBannerAttachment({
  className,
  ...props
}: ComposerBannerAttachmentProps) {
  return (
    <div
      data-slot="composer-banner-attachment"
      className={cn(COMPOSER_BANNER_ATTACHMENT_CLASS, className)}
      {...props}
    />
  );
});
