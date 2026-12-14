import { type BrandedService, createServiceId } from '@batonai/bedrock/di';
/** Creates and focuses the isolated desktop window. */
export interface IWindowService extends BrandedService {
  /** Loads the renderer; rejects on load failure. Call after daemon readiness. */
  create(): Promise<void>;
  /** Restores and focuses an existing window; does nothing before creation. */
  focus(): void;
  /** Shows the window and passes an internal destination to the renderer. */
  openDestination(destination: string): void;
  /** Destroys the window for an explicit app quit. */
  destroy(): void;
}
export const IWindowService = createServiceId<IWindowService>()('windowService');
