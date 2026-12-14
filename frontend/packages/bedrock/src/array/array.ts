/**
 * 提供一系列数组的辅助函数
 */

/**
 * 去掉数组前面满足条件的项
 */
export function trimStart<T>(arr: T[], condition: (element: T) => boolean): T[] {
  let index = 0;
  while (index < arr.length && condition(arr[index] as T)) {
    index++;
  }
  return arr.slice(index);
}

/**
 * 去掉数组后面满足条件的项
 */
export function trimEnd<T>(arr: T[], condition: (element: T) => boolean): T[] {
  let index = arr.length - 1;
  while (index >= 0 && condition(arr[index] as T)) {
    index--;
  }
  return arr.slice(0, index + 1);
}
