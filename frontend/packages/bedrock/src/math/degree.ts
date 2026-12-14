const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

/**
 * 弧度转角度
 */
export function radToDeg(radians: number): number {
  return radians * RAD2DEG;
}

/**
 * 角度转弧度
 */
export function degToRad(degree: number): number {
  return degree * DEG2RAD;
}
