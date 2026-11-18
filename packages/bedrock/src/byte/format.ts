export function getDefaultFormat(value: number) {
  if (value < 0.1 * 1024) {
    // 小于0.1KB，则转化成B
    return 'b';
  }
  if (value < 0.1 * 1024 * 1024) {
    // 小于0.1MB，则转化成KB
    return 'kb';
  }
  if (value < 1 * 1024 * 1024 * 1024) {
    // 小于0.1GB，则转化成MB
    return 'mb';
  }
  if (value < 1 * 1024 * 1024 * 1024 * 1024) {
    // 其他转化成GB
    return 'gb';
  }
  return 'tb';
}

const formatMap = {
  b: (value: number) => `${value.toFixed(2)}B`,
  kb: (value: number) => `${(value / 1024).toFixed(2)}KB`,
  mb: (value: number) => `${(value / (1024 * 1024)).toFixed(2)}MB`,
  gb: (value: number) => `${(value / (1024 * 1024 * 1024)).toFixed(2)}GB`,
  tb: (value: number) => `${(value / (1024 * 1024 * 1024 * 1024)).toFixed(2)}TB`,
};

export function byteSizeFormat(limit: number, format?: 'b' | 'kb' | 'mb' | 'gb' | 'tb'): string {
  let size = '';

  const resetFormat = format || getDefaultFormat(limit);

  size = formatMap[resetFormat](limit);

  const sizeStr = `${size}`; // 转成字符串
  const index = sizeStr.indexOf('.'); // 获取小数点处的索引
  const dou = sizeStr.substr(index + 1, 2); // 获取小数点后两位的值
  if (dou === '00') {
    // 判断后两位是否为00，如果是则删除00
    return sizeStr.substring(0, index) + sizeStr.substr(index + 3, 2);
  }
  return size;
}
