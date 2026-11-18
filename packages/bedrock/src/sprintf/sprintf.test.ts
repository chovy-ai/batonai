import { sprintf } from './sprintf';

describe('sprintf', () => {
  it('case1', () => {
    expect(sprintf('tutti yyds!!')).toBe('tutti yyds!!');
  });

  // 没有传递参数，不进入匹配模式
  it('case2', () => {
    expect(sprintf('tutti%% %dweb yyds!!')).toBe('tutti%% %dweb yyds!!');
  });

  // 匹配数值
  it('case3', () => {
    expect(sprintf('tutti %d yyds!!', 666)).toBe('tutti 666 yyds!!');
  });

  // 匹配非数值
  it('case4', () => {
    expect(sprintf('tutti %d yyds!!', 'not number')).toBe('tutti NaN yyds!!');
  });

  // 匹配浮点数
  it('case5', () => {
    expect(sprintf('tutti %d yyds!!', 1.888)).toBe('tutti 1.888 yyds!!');
  });

  // 匹配字符串
  it('case6', () => {
    expect(sprintf('tutti %s yyds!!', 'dddd')).toBe('tutti dddd yyds!!');
  });

  // 匹配布尔
  it('case7', () => {
    expect(sprintf('tutti %b yyds!!', true)).toBe('tutti true yyds!!');
  });

  // 匹配布尔
  it('case8', () => {
    expect(sprintf('tutti %b yyds!!', false)).toBe('tutti false yyds!!');
  });

  // 转义%
  it('case9', () => {
    expect(sprintf('tutti %% %s yyds!!', 'run')).toBe('tutti % run yyds!!');
  });

  // 匹配对象
  it('case10', () => {
    expect(sprintf('tutti %v yyds!!', { foo: 'bar' })).toBe('tutti {"foo":"bar"} yyds!!');
  });

  it('case11', () => {
    expect(sprintf('tutti %v yyds!!', 233)).toBe('tutti 233 yyds!!');
  });

  it('case12', () => {
    expect(sprintf('tutti %v yyds!!', false)).toBe('tutti false yyds!!');
  });

  it('case13', () => {
    expect(sprintf('tutti %v yyds!!', 'dddd')).toBe('tutti "dddd" yyds!!');
  });

  // 匹配对象，序列化错误
  it('case14', () => {
    const a: { [key: string]: unknown } = {};
    a.a = a;
    expect(sprintf('tutti %v yyds!!', a)).toBe('[invalid formatted message]tutti %v yyds!!');
  });

  // 匹配很多
  it('case15', () => {
    expect(sprintf('tutti %d %b %s %v!!', 233, true, 'yyds', { foo: 'bar' })).toBe(
      'tutti 233 true yyds {"foo":"bar"}!!',
    );
  });

  // 参数数量对不上
  it('case16', () => {
    expect(sprintf('tutti %d %b %s %s %v!!', 233, true, 'yyds', { foo: 'bar' })).toBe(
      'tutti 233 true yyds [object Object] undefined!!',
    );
  });

  // 参数数量多了，多余部分追加
  it('case17', () => {
    expect(sprintf('tutti', 233, true, 'yyds', { foo: 'bar' })).toBe(
      'tutti 233 true yyds [object Object]',
    );
  });

  // 参数数量多了，多余部分追加
  it('case18', () => {
    expect(sprintf('tutti %d!!', 233, true, 'yyds')).toBe('tutti 233!! true yyds');
  });
});
