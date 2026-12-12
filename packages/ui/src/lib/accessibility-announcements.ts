import { uiMessages } from '../i18n/ui-messages';

let latestOpen = false;
let firstWritePending = false;

export function announceSidebarVisibility(open: boolean) {
  latestOpen = open;
  if (firstWritePending) {
    return;
  }
  let container = document.getElementById('workspace-visibility-alerts');
  const created = !container;
  if (!container) {
    container = document.createElement('div');
    container.id = 'workspace-visibility-alerts';
    container.className = 'sr-only';
    for (let index = 0; index < 2; index++) {
      const alert = document.createElement('div');
      alert.setAttribute('aria-live', 'polite');
      alert.setAttribute('aria-atomic', 'true');
      container.append(alert);
    }
    document.body.append(container);
  }
  const [first, second] = Array.from(container.children);
  if (!first || !second) {
    return;
  }
  const write = () => {
    firstWritePending = false;
    const next = first.textContent ? second : first;
    first.textContent = '';
    second.textContent = '';
    next.textContent = latestOpen ? uiMessages.t('sidebarShown') : uiMessages.t('sidebarHidden');
  };
  if (created) {
    firstWritePending = true;
    setTimeout(write, 100);
  } else {
    write();
  }
}
