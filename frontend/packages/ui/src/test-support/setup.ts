// Tell React that tests drive updates through act(), so it warns about updates outside act().
Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true);
