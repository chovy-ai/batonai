/** Read text geometry, then select with native pointer input; never mutate selection in JS. */
export async function selectText(page, selector, text) {
  const rect = await page.evaluate(
    ({ selector, text }) => {
      const root = document.querySelector(selector);
      if (!root) {
        throw new Error(`Missing text root: ${selector}`);
      }
      const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      while (walk.nextNode()) {
        const index = walk.currentNode.textContent.indexOf(text);
        if (index < 0) {
          continue;
        }
        const range = document.createRange();
        range.setStart(walk.currentNode, index);
        range.setEnd(walk.currentNode, index + text.length);
        return range.getBoundingClientRect().toJSON();
      }
      throw new Error(`Missing phrase: ${text}`);
    },
    { selector, text },
  );
  await page.mouse.move(rect.x, rect.y + rect.height / 2);
  await page.mouse.down();
  await page.mouse.move(rect.right, rect.y + rect.height / 2);
  await page.mouse.up();
  await page.waitForSelector('[role="toolbar"]');
}
