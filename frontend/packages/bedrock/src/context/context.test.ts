import { makeEntryContext, makeUserInputContext } from './context';

describe('context', () => {
  it('bind', () => {
    const context = makeEntryContext();
    expect(context.getValue('tutti')).toBeUndefined();
    context.setValue('tutti', true);
    expect(context.getValue('tutti')).toBeTruthy();
  });

  it('background', () => {
    const context = makeUserInputContext();
    context.setValue('tutti', true);
    const newContext = context.background();
    expect(newContext.getValue('tutti')).toBeUndefined();
  });
});
