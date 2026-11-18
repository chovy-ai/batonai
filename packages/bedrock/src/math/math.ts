/**
 * 安全的toFixed，不会出现小数精度的特殊情况
 */
function safeToFixed(value: string, precision = 0) {
  let formattedValue = value;
  if (!precision) {
    precision = 0;
  }
  if (formattedValue.indexOf('.') === -1) {
    formattedValue += '.';
  }
  formattedValue += '0'.repeat(precision + 1);

  const regex = new RegExp(`^(-|\\+)?(\\d+(\\.\\d{0,${precision + 1}})?)\\d*$`);
  if (!regex.test(formattedValue)) {
    return value;
  }
  const match = regex.exec(formattedValue)!;
  let integerPart = `0${match[2]}`;
  const pm = match[1] ?? '';
  const decimalPartLength = match[3]!.length;
  let shouldRoundUp = true;

  if (decimalPartLength === precision + 2) {
    const decimalArray = integerPart.match(/\d/g)!;

    if (parseInt(decimalArray[decimalArray.length - 1]!, 10) > 4) {
      for (let i = decimalArray.length - 2; i >= 0; i--) {
        const temp = parseInt(decimalArray[i]!, 10) + 1;

        // eslint-disable-next-line max-depth
        if (temp === 10) {
          decimalArray[i]! = '0';
          shouldRoundUp = i !== 1;
        } else {
          decimalArray[i]! = String(temp);
          break;
        }
      }
    }
    integerPart = decimalArray
      .join('')
      .replace(new RegExp(`(\\d+)(\\d{${precision}})\\d$`), '$1.$2');
  }

  if (shouldRoundUp) {
    integerPart = integerPart.substring(1);
  }

  return (pm + integerPart).replace(/\.$/, '');
}

/**
 * 将某个double转为指定精度小数位
 *
 * 注意：
 * 0.6 * 3 = 1.7999999999999998
 * toFixedDecimal(0.6 * 3, 1) = 1.8
 * 没有使用系统默认的toFixed()，会有精度问题
 *
 * @param value 原始double类型值
 * @param precision 期望小数的精度
 */
export function toFixedDecimal(value: number, precision: number): number {
  return Number(safeToFixed(String(value), precision));
}
