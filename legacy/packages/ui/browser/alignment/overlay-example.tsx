import { Button, Popover, TooltipProvider } from '@batonai/ui/components';

export function AlignmentOverlay() {
  return (
    <TooltipProvider>
      <main className="flex min-h-screen items-start justify-end gap-2 bg-background p-5">
        <Button variant="ghost">Adjacent action</Button>
        <Popover
          label="Appearance"
          showTriggerTooltip
          trigger={<Button variant="ghost">Appearance</Button>}
        >
          <Button variant="ghost">Theme choice</Button>
        </Popover>
      </main>
    </TooltipProvider>
  );
}
