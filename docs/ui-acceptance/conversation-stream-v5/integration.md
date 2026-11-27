# Integration with main

The visual evidence in this directory was captured on the conversation stream implementation before integrating main. The first implementation commit is `0e0ffa35`; the integrated main commit is `df7e59ed5735cf1fa2ca1d704cc2f9740f317617` (task v2 UI).

Merge resolution keeps both task comment composer appearance and conversation compact composer behavior. Task and conversation typography tokens coexist; faint text uses the shared semantic color with a conversation-only override. Markdown retains the task caller's `className` extension. The v5 conversation column and resource positioning remain as captured.

The repository had no GitHub Actions workflow. `Frontend CI` now runs lint/generated-contract checks, type checking, unit tests, architecture boundary tests, Storybook build and all Storybook Chromium interaction/accessibility tests on Linux. Actions are pinned to commit SHAs and have read-only repository permissions. Existing exact-pixel Playwright baselines are macOS-specific and are verified locally without changing their thresholds or updating snapshots.

The previous visual acceptance remains **different**. CI is an engineering gate and does not resolve missing full-panel design references, the single-choice height mismatch, secret-input positioning or unavailable provider metadata.

Local integration validation: typecheck (10 tasks), unit tests (9 tasks), boundary tests and Storybook build passed. The full browser result and CI run are recorded in the PR before merge.
