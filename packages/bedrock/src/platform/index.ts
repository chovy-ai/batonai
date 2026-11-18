/* eslint-disable @typescript-eslint/naming-convention */
let _isWindows = false;
let _isMac = false;
let _isLinux = false;
let _isWeb = false;
let _isIOS = false;
let _isAndroid = false;
let _isMobile = false;
let _isIPad = false;
let _isFirefox = false;
let _isChrome = false;
let _isSafari = false;
let _userAgent: string | undefined;

// Web environment
if (typeof navigator === 'object') {
  _userAgent = navigator.userAgent;
  _isWindows = _userAgent.indexOf('Windows') >= 0;
  _isIOS =
    (_userAgent.indexOf('Macintosh') >= 0 ||
      _userAgent.indexOf('iPad') >= 0 ||
      _userAgent.indexOf('iPhone') >= 0) &&
    Boolean(navigator.maxTouchPoints) &&
    navigator.maxTouchPoints > 0;
  _isAndroid = _userAgent.indexOf('Android') >= 0;
  _isLinux = _userAgent.indexOf('Linux') >= 0;
  _isMobile = _userAgent.indexOf('Mobi') >= 0;
  _isIPad = _userAgent.indexOf('iPad') >= 0;
  _isMac = !_isMobile && _userAgent.indexOf('Macintosh') >= 0;
  _isFirefox = /firefox/i.test(_userAgent);
  _isChrome = /chrome/i.test(_userAgent);
  _isSafari = /^((?!chrome|android).)*safari/i.test(_userAgent);
  _isWeb = true;
}

export const isWindows: boolean = _isWindows;
export const isMac: boolean = _isMac;
export const isLinux: boolean = _isLinux;
export const isWeb: boolean = _isWeb;
export const isIOS: boolean = _isIOS;
export const isAndroid: boolean = _isAndroid;
export const isIPad: boolean = _isIPad;
export const isMobile: boolean = _isMobile;
export const isChrome: boolean = _isChrome;
export const isFirefox: boolean = _isFirefox;
export const isSafari: boolean = _isSafari;

/**
 * 判断是否为 Arc 浏览器
 * arc 浏览器判定方式比较奇特，无法通过 UA 判断
 * https://stackoverflow.com/questions/76123232/can-javascript-detect-the-arc-browser
 */
export function isArcBrowser(): boolean {
  return !!getComputedStyle(document.documentElement).getPropertyValue('--arc-palette-title');
}

/** ace2.0 不再提供这个方法  用于判断是否为浏览器环境*/
export function isBrowser(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.document !== 'undefined' &&
    typeof window.document.createElement !== 'undefined'
  );
}
