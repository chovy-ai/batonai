/** Project picker v2: 600px surface, 52px search, 46px rows, 48px action and 44px footer. */
export const projectPickerDialogStyle = [
  'baton-conversation-chrome top-[16.444dvh] max-w-150',
  '[&_[data-slot=command-search]]:h-13 [&_[data-slot=command-search]]:gap-3 [&_[data-slot=command-search]]:pl-5 [&_[data-slot=command-search]>span:first-child]:size-4.5 [&_[data-slot=command-search]_svg]:size-4.5 [&_[cmdk-input]]:text-[15px]',
  '[&_[cmdk-list]]:pt-1 [&_[cmdk-list]]:pb-2 [&_[cmdk-group-heading]]:flex [&_[cmdk-group-heading]]:h-7.5 [&_[cmdk-group-heading]]:items-center [&_[cmdk-group-heading]]:py-0 [&_[cmdk-group-heading]]:text-[12px]! [&_[cmdk-group-heading]]:translate-y-px',
  '[&_[cmdk-group-items]]:gap-0 [&_[cmdk-item]]:h-11.5 [&_[cmdk-item]]:min-h-11.5 [&_[cmdk-item]]:items-center [&_[cmdk-item]]:py-0 [&_[cmdk-item]]:pr-3.5 [&_[cmdk-item]>span[aria-hidden]]:mt-0 [&_[cmdk-item]>div]:space-y-0',
  '[&_[data-slot=command-item-end]]:gap-5.25 [&_[data-slot=command-item-label]]:translate-y-[0.5px] [&_[cmdk-item]:not(:has([data-slot=command-item-label]+div))_[data-slot=command-item-label]]:-translate-y-[0.5px] [&_[data-slot=command-item-label]]:leading-5 [&_[data-slot=command-item-label]+div]:leading-4.5',
  '[&_[data-slot=command-list-footer]]:h-12 [&_[data-slot=command-list-footer]_button]:h-10 [&_[data-slot=command-list-footer]_button]:text-body [&_[data-slot=command-list-footer]_button]:gap-4 [&_[data-slot=command-list-footer]_button]:-translate-y-[0.5px]',
].join(' ');
