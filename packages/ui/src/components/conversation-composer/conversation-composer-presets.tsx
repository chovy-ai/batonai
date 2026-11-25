import { uiMessages } from '../../i18n/ui-messages';
import {
  AntigravityLogo,
  Bot,
  ClaudeLogo,
  LockOpen,
  OpenAIBlossom,
  ShieldCheck,
} from '../../icons';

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
  codex: <OpenAIBlossom size={16} aria-hidden="true" />,
  antigravity: <AntigravityLogo size={16} aria-hidden="true" />,
};
