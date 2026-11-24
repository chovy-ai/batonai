import { memo } from 'react';
import { GitFork, ListChecks, MessageSquare, Users } from '../../icons';

const icons = {
  github: GitFork,
  breakdown: ListChecks,
  review: MessageSquare,
  interaction: Users,
} as const;

export type WelcomeSuggestionIconName = keyof typeof icons;

export const WelcomeSuggestionIcon = memo(function WelcomeSuggestionIcon({
  name,
}: {
  name: WelcomeSuggestionIconName;
}) {
  const Icon = icons[name];
  return <Icon aria-hidden="true" />;
});
