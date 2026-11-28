/** Read visible native layout; never changes font metrics or hides failing nodes. */
export function readTypography() {
  const visible = (element) => {
    for (let ancestor = element; ancestor; ancestor = ancestor.parentElement) {
      const style = getComputedStyle(ancestor);
      if (style.visibility === 'hidden' || Number(style.opacity) === 0) {
        return false;
      }
    }
    const rect = element.getBoundingClientRect();
    return (
      rect.width > 0 &&
      rect.height > 0 &&
      rect.right > 0 &&
      rect.bottom > 0 &&
      rect.top < innerHeight &&
      getComputedStyle(element).visibility !== 'hidden'
    );
  };
  const smallText = [];
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) {
    const node = walk.currentNode;
    const element = node.parentElement;
    if (
      !element ||
      !node.textContent.trim() ||
      !visible(element) ||
      element.closest('svg,style,script')
    ) {
      continue;
    }
    const size = Number.parseFloat(getComputedStyle(element).fontSize);
    if (size < 11) {
      smallText.push({ text: node.textContent.slice(0, 60), size });
    }
  }
  const smallIcons = [...document.querySelectorAll('svg[data-icon],img[alt=Antigravity]')]
    .filter(visible)
    .map((element) => ({
      icon: element.getAttribute('data-icon') ?? element.getAttribute('alt'),
      width: element.getBoundingClientRect().width,
      height: element.getBoundingClientRect().height,
    }))
    .filter(({ width, height }) => width < 12 || height < 12);
  const inputOutlines = [...document.querySelectorAll('input,textarea,[contenteditable]')]
    .filter(visible)
    .filter((element) => getComputedStyle(element).outlineStyle !== 'none')
    .map((element) => element.getAttribute('data-slot'));
  const boldTools = [
    ...document.querySelectorAll(
      '[data-appearance=log-entry] [data-slot=collapsible-title], [data-slot=conversation-tool-provider], [data-slot=conversation-command-output] header > span',
    ),
  ]
    .filter(visible)
    .filter((element) => Number(getComputedStyle(element).fontWeight) > 400)
    .map((element) => element.textContent);
  return { smallText, smallIcons, inputOutlines, boldTools };
}
