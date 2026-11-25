import { uiMessages } from '../../i18n/ui-messages';
import { Bot, ClaudeLogo, LockOpen, OpenAIBlossom, ShieldCheck } from '../../icons';

export const conversationPermissionOptions = [
  {
    value: 'default',
    get label() {
      return uiMessages.t('composerPermissionDefaultLabel');
    },
    get description() {
      return uiMessages.t('composerPermissionDefaultDesc');
    },
    icon: <ShieldCheck />,
  },
  {
    value: 'auto',
    get label() {
      return uiMessages.t('composerPermissionAutoLabel');
    },
    get description() {
      return uiMessages.t('composerPermissionAutoDesc');
    },
    icon: <Bot />,
  },
  {
    value: 'full_access',
    get label() {
      return uiMessages.t('composerPermissionFullLabel');
    },
    get selectedLabel() {
      return uiMessages.t('composerPermissionFullLabel');
    },
    get description() {
      return uiMessages.t('composerPermissionFullDesc');
    },
    icon: <LockOpen />,
  },
] as const;

export const conversationProviderIcons = {
  claude: <ClaudeLogo size={16} aria-hidden="true" />,
  codex: (
    <span className="flex size-4 shrink-0 items-center justify-center overflow-hidden">
      <OpenAIBlossom size={32} aria-hidden="true" />
    </span>
  ),
};
