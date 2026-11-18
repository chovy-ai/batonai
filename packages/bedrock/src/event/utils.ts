import { EmptyDispose } from '../dispose';
import type { Event } from './emitter';

export const NeverEvent: Event<[unknown]> = () => {
  return EmptyDispose;
};
