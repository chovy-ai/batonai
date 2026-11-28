// Use the production desktop router and top bar; only daemon connectivity and
// the unrelated chat page are fixtures. Task routes retain their real services.
import { MessageSquare } from '@batonai/ui/icons';
import { UiConfigurationService } from '../../../apps/desktop/src/renderer/ui-configuration/impl/ui-configuration-service';
import { taskBoardModule } from '../../../apps/desktop/src/renderer/ui-configuration/registrations/task-board/register';
import { taskBoardRoutes } from '../../../apps/desktop/src/renderer/ui-configuration/registrations/task-board/task-board-routes';
import { IUiConfigurationService } from '../../../apps/desktop/src/renderer/ui-configuration/ui-configuration.interface';
import { ServiceRegistry } from '../../../packages/bedrock/src/di';
import { IDaemonStatusService } from '../../../packages/features/daemon-status/src';
import { fixture } from './fixtures';

const chatId = 'acceptance-chat';
const ChatPlaceholder = () => <div className="p-4">BatonAI Chat</div>;

export function createDesktopPreview(scene: string) {
  const ui = new UiConfigurationService(
    {
      defaultPageId: taskBoardRoutes.board,
      pages: [
        ...taskBoardModule.pages,
        {
          id: chatId,
          path: '/acceptance-chat',
          title: 'BatonAI Chat',
          icon: MessageSquare,
          component: ChatPlaceholder,
        },
      ],
      createTab: () => ({ pageId: chatId }),
    },
    () => undefined,
    fixture.container,
  );
  const container = fixture.container.createChild(
    new ServiceRegistry()
      .registerInstance(IUiConfigurationService, ui)
      .registerInstance(IDaemonStatusService, {
        _serviceBrand: undefined,
        model: { status: 'connected', info: undefined, error: undefined },
        start() {},
      }),
  );
  ui.initialize();
  ui.openPage(chatId);
  ui.navigatePage(taskBoardRoutes.board);
  if (scene === 'project') {
    ui.navigatePage(taskBoardRoutes.projectBoard, { projectId: 'core' });
  }
  const boardTab = ui.model.activeTabId;
  if (scene === 'detail') {
    ui.openPage(taskBoardRoutes.issueDetail, { issueId: 'BAT-142' });
  } else {
    ui.openPage(chatId);
    if (boardTab) {
      ui.selectTab(boardTab);
    }
  }
  window.addEventListener('pagehide', () => container.dispose(), { once: true });
  return { container, ui };
}
