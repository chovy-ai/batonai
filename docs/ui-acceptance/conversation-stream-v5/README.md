# Conversation stream v5 evidence

The implementation aligns the conversation stream and its shared components with the v5 vector specification. This is an incremental delivery: **full visual acceptance has not passed**. See [acceptance](acceptance.md) for the remaining differences and missing panel references.

- [Review gallery](review.html): design, actual, strict heatmap and anti-alias diff for 51 scenes in both themes.
- [Owner attribution](owner-attribution.md): source node, DOM selector and rendering owner.
- `reference/`: native-resolution design raster and fixed crops.
- `pass-6-round-3/`: final pre-integration capture, DOM and deterministic metrics. Earlier iterations are preserved in the local visualization archive rather than committed to Git.
- `verification/`: component/browser results and full panel captures. Log files linked from the report are included as evidence.

## Reproduction

Run `pnpm install --frozen-lockfile`, then `pnpm exec vite --config docs/ui-acceptance/conversation-stream-v5/vite.config.ts --port 6018`. The preview fixtures render production components with fixed IO; they are not daemon/provider end-to-end tests.

The capture and panel verification scripts run through `ego-browser nodejs` after reading `ego-browser skill`. Update the explicit repository root and TaskSpace ID in those scripts for your checkout. Use a new round name to preserve existing evidence. Fonts must include Helvetica Neue and Menlo; screenshots use DPR 1.

`compare.py <round>` needs Pillow, NumPy, scikit-image and pixelmatch, plus the `ui-screenshot-compare` skill. Update its skill path for your environment. It compares exact fixed dimensions without alignment or rescaling; strict threshold is 0 and pixelmatch threshold is 0.1 with `includeAA=false`.

Native PDF previews require checking the rendered document after plugin initialization; `isLoading=false` alone does not establish painted page content. The final light/dark window images were checked with computer-use screenshots and OCR.

Screenshots were captured before integrating newer main changes. Integration validation is recorded separately; these reference measurements are not silently presented as new captures of the merged tree.
