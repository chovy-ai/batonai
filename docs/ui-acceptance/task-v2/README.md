# Task v2 SVG acceptance after main integration

Implementation: `fc0a9462520a1cabec3880707e62f42f81acfffe`. Includes main `d1004f2f3d0460e035942a0cf64aa328b880723a`.

**Result: visually different; strict pixel acceptance is not passed.**

Aligns the task board, Peek, task detail, live execution, comments, properties, worktree actions and project panels with the task v2 SVG. Cursor is the default editor. The task implementation was completed in three visual correction rounds. This evidence is a fresh capture after resolving the subsequent main merge.

[Source SVG](../../布局/batonai-task-board-v2-2624x3920.svg) · [30-module owner map](modules.json) · [DOM attribution](attribution.json) · [Environment](environment.json) · [Raw metrics](integrated-metrics.json)

Capture contract: 1280 × 820, DPR 1, en-US, fonts ready, frozen animations/caret. No masks, resizing or image registration. The reference SVG and actual UI were captured in the same browser.

| Scene         | Strict difference | Antialias difference | Evidence                                                                                                                                                                               |
| ------------- | ----------------: | -------------------: | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| board-light   |           13.043% |               1.663% | [SVG](frames/board-light/reference.png) · [Actual](frames/board-light/actual.png) · [Strict](frames/board-light/strict-diff.png) · [AA](frames/board-light/antialias-diff.png)         |
| board-dark    |           12.567% |               1.598% | [SVG](frames/board-dark/reference.png) · [Actual](frames/board-dark/actual.png) · [Strict](frames/board-dark/strict-diff.png) · [AA](frames/board-dark/antialias-diff.png)             |
| peek-light    |           14.439% |               1.943% | [SVG](frames/peek-light/reference.png) · [Actual](frames/peek-light/actual.png) · [Strict](frames/peek-light/strict-diff.png) · [AA](frames/peek-light/antialias-diff.png)             |
| peek-dark     |           13.972% |               1.809% | [SVG](frames/peek-dark/reference.png) · [Actual](frames/peek-dark/actual.png) · [Strict](frames/peek-dark/strict-diff.png) · [AA](frames/peek-dark/antialias-diff.png)                 |
| detail-light  |            9.808% |               2.136% | [SVG](frames/detail-light/reference.png) · [Actual](frames/detail-light/actual.png) · [Strict](frames/detail-light/strict-diff.png) · [AA](frames/detail-light/antialias-diff.png)     |
| detail-dark   |            9.163% |               2.014% | [SVG](frames/detail-dark/reference.png) · [Actual](frames/detail-dark/actual.png) · [Strict](frames/detail-dark/strict-diff.png) · [AA](frames/detail-dark/antialias-diff.png)         |
| project-light |           10.167% |               1.749% | [SVG](frames/project-light/reference.png) · [Actual](frames/project-light/actual.png) · [Strict](frames/project-light/strict-diff.png) · [AA](frames/project-light/antialias-diff.png) |
| project-dark  |            9.987% |               1.660% | [SVG](frames/project-dark/reference.png) · [Actual](frames/project-dark/actual.png) · [Strict](frames/project-dark/strict-diff.png) · [AA](frames/project-dark/antialias-diff.png)     |

## Integration decisions

- Keep main's latest conversation editor, highlighting, IME, font and layout changes. Preserve task comment inputs as a separate appearance with their existing 18px / 14px radii.
- Resolve duplicated conversation buckets and queue summary props introduced by the automatic merge.
- Keep task-only density tokens, icons, toolbar sizing and worktree actions. Required owner assertions for the sort control, keyboard collapse, 96 × 24 editor buttons and property positions pass in both themes.
- Main changes global font families, text rendering and muted colors. The post-integration AA range is 1.598%–2.136%, versus 0.721%–0.787% before integration. The earlier visual metrics do not describe this merged implementation. Snapshot baselines are updated only for reviewed icon-rail spacing and SearchInput ring-shadow changes; the SVG comparison remains unchanged and still fails strict acceptance.

## Panels

The original visual pass captured 174 expanded and edge states. Integration rechecks retain 72 screenshots below, including filters, batch actions, create/edit dialogs, project modes, transcript expansion and loading/error states. There are no independent SVG references for these expanded states, so their screenshots demonstrate coverage rather than pixel equality.

![Panel contact sheet 01](contact-sheets/01.jpg)
![Panel contact sheet 02](contact-sheets/02.jpg)
![Panel contact sheet 03](contact-sheets/03.jpg)

<details><summary>All integration panel screenshots</summary>

- [batch-assignee-dark](panels/batch-assignee-dark.png)
- [batch-assignee-light](panels/batch-assignee-light.png)
- [batch-priority-dark](panels/batch-priority-dark.png)
- [batch-priority-light](panels/batch-priority-light.png)
- [batch-status-dark](panels/batch-status-dark.png)
- [batch-status-light](panels/batch-status-light.png)
- [board-assignee-dark](panels/board-assignee-dark.png)
- [board-assignee-light](panels/board-assignee-light.png)
- [board-create-issue-dark](panels/board-create-issue-dark.png)
- [board-create-issue-light](panels/board-create-issue-light.png)
- [board-create-project-dark](panels/board-create-project-dark.png)
- [board-create-project-light](panels/board-create-project-light.png)
- [board-display-dark](panels/board-display-dark.png)
- [board-display-light](panels/board-display-light.png)
- [board-label-dark](panels/board-label-dark.png)
- [board-label-light](panels/board-label-light.png)
- [board-priority-dark](panels/board-priority-dark.png)
- [board-priority-light](panels/board-priority-light.png)
- [board-sort-dark](panels/board-sort-dark.png)
- [board-sort-light](panels/board-sort-light.png)
- [detail-add-subissue-dark](panels/detail-add-subissue-dark.png)
- [detail-add-subissue-light](panels/detail-add-subissue-light.png)
- [detail-completed-run-dark](panels/detail-completed-run-dark.png)
- [detail-completed-run-light](panels/detail-completed-run-light.png)
- [detail-description-edit-dark](panels/detail-description-edit-dark.png)
- [detail-description-edit-light](panels/detail-description-edit-light.png)
- [detail-edge-compaction-dark](panels/detail-edge-compaction-dark.png)
- [detail-edge-compaction-light](panels/detail-edge-compaction-light.png)
- [detail-edge-file-change-dark](panels/detail-edge-file-change-dark.png)
- [detail-edge-file-change-light](panels/detail-edge-file-change-light.png)
- [detail-edge-load-error-dark](panels/detail-edge-load-error-dark.png)
- [detail-edge-load-error-light](panels/detail-edge-load-error-light.png)
- [detail-edge-loading-dark](panels/detail-edge-loading-dark.png)
- [detail-edge-loading-light](panels/detail-edge-loading-light.png)
- [detail-edge-no-runs-dark](panels/detail-edge-no-runs-dark.png)
- [detail-edge-no-runs-light](panels/detail-edge-no-runs-light.png)
- [detail-edge-tool-failed-dark](panels/detail-edge-tool-failed-dark.png)
- [detail-edge-tool-failed-light](panels/detail-edge-tool-failed-light.png)
- [detail-edge-turn-failed-dark](panels/detail-edge-turn-failed-dark.png)
- [detail-edge-turn-failed-light](panels/detail-edge-turn-failed-light.png)
- [detail-more-menu-dark](panels/detail-more-menu-dark.png)
- [detail-more-menu-light](panels/detail-more-menu-light.png)
- [detail-title-edit-dark](panels/detail-title-edit-dark.png)
- [detail-title-edit-light](panels/detail-title-edit-light.png)
- [owner-board-dark](panels/owner-board-dark.png)
- [owner-board-light](panels/owner-board-light.png)
- [owner-detail-dark](panels/owner-detail-dark.png)
- [owner-detail-light](panels/owner-detail-light.png)
- [owner-peek-dark](panels/owner-peek-dark.png)
- [owner-peek-light](panels/owner-peek-light.png)
- [peek-expanded-dark](panels/peek-expanded-dark.png)
- [peek-expanded-light](panels/peek-expanded-light.png)
- [project-edit-dialog-dark](panels/project-edit-dialog-dark.png)
- [project-edit-dialog-light](panels/project-edit-dialog-light.png)
- [project-in-place-dark](panels/project-in-place-dark.png)
- [project-in-place-light](panels/project-in-place-light.png)
- [project-priority-dark](panels/project-priority-dark.png)
- [project-priority-light](panels/project-priority-light.png)
- [project-status-dark](panels/project-status-dark.png)
- [project-status-light](panels/project-status-light.png)
- [project-tree-menu-dark](panels/project-tree-menu-dark.png)
- [project-tree-menu-light](panels/project-tree-menu-light.png)
- [project-worktree-dark](panels/project-worktree-dark.png)
- [project-worktree-light](panels/project-worktree-light.png)
- [storybook-components-executionstream--workbench-dark](panels/storybook-components-executionstream--workbench-dark.png)
- [storybook-components-executionstream--workbench-light](panels/storybook-components-executionstream--workbench-light.png)
- [storybook-components-kanban--task-detail-error-dark](panels/storybook-components-kanban--task-detail-error-dark.png)
- [storybook-components-kanban--task-detail-error-light](panels/storybook-components-kanban--task-detail-error-light.png)
- [storybook-components-kanban--task-detail-loading-dark](panels/storybook-components-kanban--task-detail-loading-dark.png)
- [storybook-components-kanban--task-detail-loading-light](panels/storybook-components-kanban--task-detail-loading-light.png)
- [storybook-components-kanban--task-detail-missing-dark](panels/storybook-components-kanban--task-detail-missing-dark.png)
- [storybook-components-kanban--task-detail-missing-light](panels/storybook-components-kanban--task-detail-missing-light.png)

</details>

## Validation

- `pnpm format`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm test:boundaries`: passed. UI unit suite: 203 tests passed.
- `pnpm --filter @batonai/ui exec vitest run --config vitest.browser.config.ts`: 94 passed, 29 files passed, 1 file skipped.
- `pnpm --filter @batonai/desktop build` and `pnpm build:storybook`: passed.
- Playwright, using the repository configuration with an isolated Storybook on port 6245 and two workers: **160 / 160 passed** on the final full run (1.2 minutes).
- Initial integration run: 140 passed / 20 failed. The code-editor timeout passed on targeted rerun. Eighteen screenshot cases were reviewed, and 20 baselines (including two focused states) were updated for intentional shared-control changes. The obsolete `Low（默认）` locator now uses exact `Low`; all interaction assertions remain. See [baseline review](baseline-review/README.md).
- Thirty modules have matching DOM owners. Both themes pass the six explicit owner regression cases.
- Lefthook lint and deadcode checks remain enabled. Deadcode is configured in report mode by the repository.

These regression tests are independent of the SVG acceptance result above.

## Remaining limitations

- SVG counts and data are internally inconsistent: two displayed execution runs are labelled as three, and sub-issue statuses conflict with the completed count. Runtime totals remain derived from model state.
- Stable project colors, actual glyph widths and SVG estimated text widths still differ. The Agent: Active chip in the SVG conflicts with the nine-card dataset; the runtime does not fake an active filter.
- Shared text keeps accessible contrast rather than adopting the rejected 2.6:1 faint text styling.
- Uses real views/services with fixed data/host fixtures, not a real daemon end-to-end run. Earlier native Electron verification opened the Read tool; Cursor launch was verified, but its login page prevented checking the opened directory inside the editor.
- Width 390px is below the Electron minimum of 960px; the fixed desktop sidebar is not a mobile navigation implementation.
