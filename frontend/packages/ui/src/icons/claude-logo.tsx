import { type AriaAttributes, memo } from 'react';
import { Image } from '../components/image/image';
import claudeLogo from './assets/claude.svg';

interface ClaudeLogoProps extends Pick<AriaAttributes, 'aria-hidden'> {
  size?: number | string;
}

// The Claude mark belongs to Anthropic.
// Source: https://platform.claude.com/docs/en/manage-claude/oauth-apps/branding-samples
export const ClaudeLogo = memo(function ClaudeLogo({
  size = 24,
  'aria-hidden': hidden,
}: ClaudeLogoProps) {
  return (
    <Image
      src={claudeLogo}
      alt="Claude"
      width={size}
      height={size}
      aria-hidden={hidden}
      className="shrink-0"
    />
  );
});
