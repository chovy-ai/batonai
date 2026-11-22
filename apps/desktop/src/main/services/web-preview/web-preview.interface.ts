import { type BrandedService, createServiceId } from '@batonai/bedrock/di';
import type { WebContents } from 'electron';

/** Displays one sandboxed web preview per owning window and validates commands from the renderer. */
export interface IWebPreviewService extends BrandedService {
  update(sender: WebContents, command: unknown): Promise<void>;
}
export const IWebPreviewService = createServiceId<IWebPreviewService>()('webPreviewService');
