import { assertNotHere } from '../assert';

const regex = {
  text: /^[^\x25]+/, // \x25 是 % 的十六进制表示
  modulo: /^\x25\x25/, // %%转义
  placeholder: /^\x25([vVbBdDsS])/,
};

type ParseResult = (string | { placeholder: string })[];

const cache = new Map<string, ParseResult>();

function parse(str: string) {
  const result: ParseResult = [];
  const cached = cache.get(str);
  if (cached) {
    return cached;
  }
  let sub = str;
  while (sub) {
    let match = regex.text.exec(sub);
    if (match) {
      result.push(match[0]);
      sub = sub.substring(match[0].length);
      continue;
    }
    match = regex.modulo.exec(sub);
    if (match) {
      result.push('%');
      sub = sub.substring(match[0].length);
      continue;
    }

    // 一定匹配到了占位符
    match = regex.placeholder.exec(sub);
    if (match?.[1]) {
      result.push({
        placeholder: match[1],
      });
      sub = sub.substring(match[0].length);
    } else {
      assertNotHere();
    }
  }
  cache.set(str, result);
  return result;
}

function replace(parseResult: ParseResult, ...args: unknown[]) {
  let message = '';
  let index = 0;
  for (const t of parseResult) {
    if (typeof t === 'string') {
      message += t;
      continue;
    }

    if (args[index] === undefined) {
      message += 'undefined';
      continue;
    }

    switch (t.placeholder.toLowerCase()) {
      case 's':
        message += String(args[index++]);
        break;
      case 'd':
        message += Number(args[index++] as number);
        break;
      case 'b':
        message += args[index++] as boolean;
        break;
      case 'v':
        message += JSON.stringify(args[index++]);
        break;
      default:
        assertNotHere();
    }
  }
  for (; index < args.length; index++) {
    message += ` ${args[index]}`;
  }

  return message;
}

export function sprintf(message: string, ...args: unknown[]) {
  if (!args.length) {
    return message;
  }
  try {
    const parseResult = parse(message);
    const formatted = replace(parseResult, ...args);
    return formatted;
  } catch (_e) {
    return `[invalid formatted message]${message}`;
  }
}
