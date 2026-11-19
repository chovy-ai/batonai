import { type AriaAttributes, memo } from 'react';
import blackBlossom from './assets/openai-blossom-black.svg';
import whiteBlossom from './assets/openai-blossom-white.svg';

interface OpenAIBlossomProps extends Pick<AriaAttributes, 'aria-hidden'> {
  size?: number | string;
}

// OpenAI owns the Blossom mark. The SVGs are from https://openai.com/brand/.
export const OpenAIBlossom = memo(function OpenAIBlossom({
  size = 24,
  'aria-hidden': hidden,
}: OpenAIBlossomProps) {
  return (
    <span className="inline-flex shrink-0" aria-hidden={hidden}>
      <img
        src={blackBlossom}
        alt="OpenAI"
        width={size}
        height={size}
        className="[[data-theme=dark]_&]:hidden"
      />
      <img
        src={whiteBlossom}
        alt="OpenAI"
        width={size}
        height={size}
        className="hidden [[data-theme=dark]_&]:block"
      />
    </span>
  );
});
