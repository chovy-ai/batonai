import { conversationCoreMessages } from './i18n';

/** Resolves transcript links within the conversation's execution directory. */
export function workspaceLink(href: string, cwd: string) {
  const decoded = decodeURIComponent(href.trim());
  const lineSuffix = decoded.match(/(?:#L(\d+)(?:C\d+)?(?:-L?\d+)?|:(\d+)(?::\d+)?(?:-\d+)?)$/i);
  const line = lineSuffix ? Number(lineSuffix[1] ?? lineSuffix[2]) : undefined;
  const location = lineSuffix ? decoded.slice(0, lineSuffix.index) : decoded;
  const pathname = location.replace(/^file:\/\/(?:localhost)?(?=\/)/i, '');
  if (
    !pathname ||
    pathname.startsWith('//') ||
    [...pathname].some((character) => character < ' ' || character.charCodeAt(0) === 127) ||
    /^[a-z][\w+.-]*:/i.test(pathname)
  ) {
    throw new Error(conversationCoreMessages.t('workspaceLinkLocalOnly'));
  }
  if (pathname.split('/').includes('..')) {
    throw new Error(conversationCoreMessages.t('workspaceLinkNoParentTraversal'));
  }
  const root = cwd.endsWith('/') ? cwd : `${cwd}/`;
  const path =
    pathname.startsWith('/') && !pathname.startsWith(root)
      ? pathname
      : normalizeRelativePath(pathname.startsWith('/') ? pathname.slice(root.length) : pathname);
  return {
    kind: path === '.' || pathname.endsWith('/') ? ('folder' as const) : ('file' as const),
    path,
    line: line !== undefined && Number.isSafeInteger(line) && line > 0 ? line : undefined,
  };
}

function normalizeRelativePath(relative: string): string {
  return (
    relative
      .split('/')
      .filter((segment) => segment && segment !== '.')
      .join('/') || '.'
  );
}
