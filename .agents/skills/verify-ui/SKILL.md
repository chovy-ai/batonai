---

name: verify-ui
description: Verify BatonAI UI changes in real Chromium using Storybook screenshots and the design.md acceptance criteria. Use after changing shared components, layout, typography, tokens, or keyboard-visible interactions.
---

1. Read the affected sections and the acceptance criteria in [docs/design.md](../../../docs/design.md). Choose stories that reproduce the changed state. Include light and dark themes and any width at which the layout changes.
2. Run `pnpm storybook --exact-port` from this checkout. If the port is occupied, start it with a free `--port` and use that port in the URLs below. Read `/index.json` and verify that the intended story ID is present.
3. Install the pinned Chromium if needed with `pnpm --filter @batonai/ui exec playwright install chromium`. Capture each case to a temporary PNG. Replace the ID, theme, viewport and output path for the case:

   ```sh
   pnpm --filter @batonai/ui exec playwright screenshot \
     --viewport-size="390,640" --wait-for-selector='[data-theme="dark"] #storybook-root > *' \
     'http://127.0.0.1:6006/iframe.html?id=browser-layout--detail&viewMode=story&globals=theme:dark' \
     /tmp/batonai-detail-dark-390.png
   ```

4. Open each PNG and record the observed result for each applicable acceptance criterion. For hover, focus or scrolling, capture the state after exercising it in Chromium. Report the story, theme, viewport and evidence path for each finding.
5. Run `pnpm test:browser` for changes to `frontend/packages/ui` components, tokens or styles. Update baselines only for an intentional appearance change and review the image diff before keeping the update. See [browser tests](../../../docs/design.md#浏览器测试) for the update command.
