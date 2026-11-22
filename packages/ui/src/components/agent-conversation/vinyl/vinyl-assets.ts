import claudeCover from './assets/claude-vinyl.png';
import codexCover from './assets/codex-vinyl.png';
import claudeLabel from './assets/provider-rail-claude-code-colorful.png';
import codexLabel from './assets/provider-rail-codex-colorful.png';

export const vinylRecords = [
  { provider: 'codex', cover: codexCover, label: codexLabel },
  { provider: 'claude', cover: claudeCover, label: claudeLabel },
] as const;

export async function decodeVinylImage(src: string): Promise<HTMLImageElement | null> {
  const image = new window.Image();
  image.src = src;
  try {
    await image.decode();
    return image;
  } catch {
    return null;
  }
}
