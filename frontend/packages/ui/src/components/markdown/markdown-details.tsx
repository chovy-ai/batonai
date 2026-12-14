import {
  Children,
  type ComponentProps,
  isValidElement,
  memo,
  type ReactNode,
  useContext,
  useMemo,
  useState,
} from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { ChevronRight } from '../../icons';
import { Collapsible } from '../collapsible/collapsible';
import { CollapsiblePanel } from '../collapsible/collapsible-panel';
import { CollapsibleTrigger } from '../collapsible/collapsible-trigger';
import { findRevealRef, MarkdownFindContext } from './markdown-find-context';

export type MarkdownDetailsProps = Pick<ComponentProps<'details'>, 'children' | 'open' | 'dir'>;

export const MarkdownDetails = memo(function MarkdownDetails({
  children,
  open = false,
  dir,
}: MarkdownDetailsProps) {
  const [isOpen, setIsOpen] = useState(Boolean(open));
  const searching = useContext(MarkdownFindContext);

  const handleReveal = usePersistCallback(() => {
    setIsOpen(true);
  });

  const handleOpenChange = usePersistCallback((nextOpen: boolean) => {
    setIsOpen(nextOpen);
  });

  const revealRef = useMemo(() => findRevealRef(handleReveal), []);

  const childNodes = Children.toArray(children);
  const summaryIndex = childNodes.findIndex(
    (child) => isValidElement(child) && child.type === 'summary',
  );
  const summaryNode = summaryIndex >= 0 ? childNodes[summaryIndex] : null;
  const summary =
    isValidElement<{ children?: ReactNode }>(summaryNode) && summaryNode.props.children
      ? summaryNode.props.children
      : 'Details';
  const content = childNodes.filter((_, index) => index !== summaryIndex);

  return (
    <div data-slot="markdown-details" className="my-2 border-y border-border/60" dir={dir}>
      <Collapsible
        open={isOpen}
        onOpenChange={handleOpenChange}
        data-markdown-details=""
        data-markdown-details-open={isOpen ? 'true' : 'false'}
      >
        <CollapsibleTrigger
          className="flex w-full cursor-pointer items-center gap-2 py-2 text-start text-sm font-medium text-foreground [&:dir(rtl):not([data-panel-open])_svg]:rotate-180 data-panel-open:[&_svg]:rotate-90"
          data-markdown-details-summary=""
        >
          <ChevronRight
            className="size-4 shrink-0 text-muted-foreground transition-transform"
            aria-hidden
          />
          <span>{summary}</span>
        </CollapsibleTrigger>
        <CollapsiblePanel ref={revealRef} hiddenUntilFound={searching}>
          <div className="pb-3 ps-6 text-foreground/90" data-markdown-details-content="">
            {content}
          </div>
        </CollapsiblePanel>
      </Collapsible>
    </div>
  );
});
