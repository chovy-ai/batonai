import { cn } from '../../lib/cn';

export function tabItemClassName(active: boolean, compact: boolean, task: boolean): string {
  return cn(
    'group/tab relative flex shrink-0 items-end',
    active
      ? 'z-10 h-9 w-auto max-w-55 min-w-37 pt-0'
      : 'h-full min-w-[174px] max-w-55 items-center px-0 py-1.5',
    task && (active ? 'h-[35px] w-49 min-w-32 max-w-49' : 'w-49 min-w-32 max-w-49 pt-1 pb-0'),
    compact && 'w-42 min-w-32 max-w-42',
    compact && 'h-8.5 items-end px-0 py-0',
  );
}

export function tabIconClassName(active: boolean, compact: boolean, task: boolean): string {
  return cn(
    'relative flex shrink-0 opacity-85 [&>svg]:size-[15px]',
    active && !task && '-top-[0.5px]',
    task && (active ? 'opacity-94' : 'opacity-80'),
    compact && 'opacity-100 [&>svg]:size-[15px]',
  );
}
