import { type AriaAttributes, memo } from 'react';
import { Image } from '../components/image/image';
import { cn } from '../lib/cn';
import antigravityLogo from './assets/antigravity.svg';

interface AntigravityLogoProps extends Pick<AriaAttributes, 'aria-hidden'> {
  size?: number | string;
  className?: string;
}

// The Antigravity mark belongs to Google.
export const AntigravityLogo = memo(function AntigravityLogo({
  size = 24,
  'aria-hidden': hidden,
  className,
}: AntigravityLogoProps) {
  return (
    <Image
      src={antigravityLogo}
      alt="Antigravity"
      width={size}
      height={size}
      aria-hidden={hidden}
      className={cn('shrink-0', className)}
    />
  );
});
