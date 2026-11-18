import { isComputedProp, isObservableProp } from 'mobx';
import { expect } from 'vitest';

export function expectAnemicModel(model: object): void {
  for (const [name, descriptor] of Object.entries(
    Object.getOwnPropertyDescriptors(Object.getPrototypeOf(model)),
  )) {
    if (name === 'constructor') {
      continue;
    }
    expect(descriptor.set, name).toBeUndefined();
    expect(typeof descriptor.value, name).not.toBe('function');
    if (descriptor.get) {
      expect(isComputedProp(model, name), name).toBe(true);
    }
  }
  for (const name of Object.keys(model)) {
    expect(isObservableProp(model, name) || isComputedProp(model, name), name).toBe(true);
  }
}
