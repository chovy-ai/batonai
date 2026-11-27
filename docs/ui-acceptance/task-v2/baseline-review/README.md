# Snapshot baseline review

The first post-merge run reported 18 screenshot failures. All 18 expected/actual/diff images were inspected before updating baselines.

- Six agent screenshots: shared SearchInput switches from a hard border to the required 0.125px ring shadow; content and layout are preserved.
- Twelve list/detail screenshots: shared IconRail top/bottom padding and row gaps follow the task SVG alignment; the page body is unchanged.
- Two focused detail screenshots use the same updated icon rail and preserve keyboard focus.
- Composer test now locates the exact label `Low`. It still checks default selection, focus, arrow navigation, one checked item, callback text and focus restoration.
- No production UI was changed during this baseline update. SVG references and their strict/antialias comparisons were not rewritten.

![Expected / actual / difference](browser-diff-review-1.jpg)
![Expected / actual / difference](browser-diff-review-2.jpg)
![Expected / actual / difference](browser-diff-review-3.jpg)
![Expected / actual / difference](browser-diff-review-4.jpg)
![Expected / actual / difference](browser-diff-review-5.jpg)
![Expected / actual / difference](browser-diff-review-6.jpg)

## Focused detail review

- light: [Before](focused-light-before.png) · [After](focused-light-after.png)
- dark: [Before](focused-dark-before.png) · [After](focused-dark-after.png)
