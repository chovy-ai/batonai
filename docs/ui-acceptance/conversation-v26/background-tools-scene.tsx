import {
  ConversationToolDetails,
  ConversationToolProvider,
  ConversationWorkTimeline,
} from '@batonai/ui/components';
import { CircleAlert, LoaderCircle } from '@batonai/ui/icons';

export function BackgroundToolsScene() {
  return (
    <ConversationWorkTimeline className="gap-2.5">
      <ConversationToolDetails
        title="pnpm --filter @batonai/ui storybook --ci"
        monospaceTitle
        titlePrefix={<ConversationToolProvider name="BG TASK" kind="background" />}
        summary="Running · 14s"
        icon={<LoaderCircle />}
        status="in_progress"
      />
      <ConversationToolDetails
        title="delegate_task"
        monospaceTitle
        titlePrefix={<ConversationToolProvider name="batonai_delegation" failed />}
        detail={<span className="font-sans text-caption">· Turn busy (202015)</span>}
        summary="Failed"
        icon={<CircleAlert />}
        status="failed"
        open={false}
      />
    </ConversationWorkTimeline>
  );
}
