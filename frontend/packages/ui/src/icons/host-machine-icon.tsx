import { Laptop, Monitor } from 'lucide-react';
import { memo } from 'react';
import { cn } from '../lib/cn';

export interface HostMachineIconProps {
  readonly label?: string;
  readonly className?: string;
}

export const HostMachineIcon = memo(function HostMachineIcon({
  label,
  className,
}: HostMachineIconProps) {
  if (label && /mac\s*mini/i.test(label)) {
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width="24"
        height="24"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        data-slot="host-machine-icon"
        data-kind="mac-mini"
        className={cn('size-3.5 shrink-0', className)}
      >
        <rect width="18" height="12" x="3" y="6" rx="2.5" />
        <circle cx="7.5" cy="12" r="1" fill="currentColor" stroke="none" />
      </svg>
    );
  }
  if (label && /macbook|laptop/i.test(label)) {
    return (
      <Laptop
        aria-hidden="true"
        data-slot="host-machine-icon"
        data-kind="laptop"
        className={cn('size-3.5 shrink-0', className)}
      />
    );
  }
  return (
    <Monitor
      aria-hidden="true"
      data-slot="host-machine-icon"
      data-kind="desktop"
      className={cn('size-3.5 shrink-0', className)}
    />
  );
});
