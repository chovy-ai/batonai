/** Command palette v26 (06 · ⌘K): 660px surface, 14px radius, 40px search, 32px rows, 40px footer. */
export const commandPaletteDialogStyle = [
  'baton-conversation-chrome max-w-(--baton-width-command-palette) rounded-(--baton-radius-2xl) bg-popover shadow-floating after:rounded-(--baton-radius-2xl) after:shadow-command-palette-inset',
  '[&_[data-slot=command-search]]:h-10 [&_[data-slot=command-search]]:gap-2 [&_[data-slot=command-search]]:bg-transparent [&_[data-slot=command-search]]:pl-3.5 [&_[data-slot=command-search]]:pr-3 [&_[data-slot=command-search]]:pb-0 [&_[data-slot=command-search]]:ring-shadow-divider-bottom',
  '[&_[data-slot=command-search]>span:first-child]:size-4 [&_[data-slot=command-search]_svg]:size-4',
  '[&_[cmdk-input]]:h-full [&_[cmdk-input]]:text-[13.5px] [&_[cmdk-input]]:placeholder:text-muted-foreground',
  '[&_[cmdk-list]]:min-h-0 [&_[cmdk-list]]:px-1.5 [&_[cmdk-list]]:pt-1.5 [&_[cmdk-list]]:pb-3 [&_[cmdk-list][data-empty=true]]:p-0',
  '[&_[cmdk-group-heading]]:flex [&_[cmdk-group-heading]]:h-6 [&_[cmdk-group-heading]]:items-start [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:pt-1 [&_[cmdk-group-heading]]:pb-0 [&_[cmdk-group-heading]]:text-meta! [&_[cmdk-group-heading]]:leading-[15px]! [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-muted-foreground',
  '[&_[cmdk-group]+[cmdk-group]_[cmdk-group-heading]]:h-5.5 [&_[cmdk-group]+[cmdk-group]_[cmdk-group-heading]]:pt-1.5',
  '[&_[cmdk-group-items]]:gap-0.5!',
  '[&_[cmdk-item]]:h-8 [&_[cmdk-item]]:min-h-8 [&_[cmdk-item]]:gap-1.75 [&_[cmdk-item]]:rounded-(--baton-radius-stream-control) [&_[cmdk-item]]:px-2.5 [&_[cmdk-item]]:py-0 [&_[cmdk-item]]:text-label [&_[cmdk-item]]:font-normal [&_[cmdk-item]]:text-foreground',
  '[&_[cmdk-item]>span[aria-hidden]>svg]:size-[15px] [&_[cmdk-item]>span[aria-hidden]>img]:size-[15px]',
  '[&_[cmdk-item][data-selected=true]]:font-medium [&_[cmdk-item][data-selected=true]>span[aria-hidden]]:text-foreground',
  '[&_[data-slot=command-item-label]]:-translate-y-[0.5px]',
  '[&_[cmdk-item]:has([data-slot=kbd])_[data-slot=command-item-label]]:-translate-y-px',
  '[&_[cmdk-item]:has([data-slot=kbd])>span[aria-hidden]]:-translate-y-[0.5px]',
  '[&_[data-slot=command-item-meta]]:translate-y-[0.5px]',
  '[&_[data-slot=command-item-end]:has([data-slot=kbd])]:-mr-0.5',
].join(' ');
