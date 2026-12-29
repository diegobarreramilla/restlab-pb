/**
 * The scroll position of an editor as the line at the top of the view, and the pixels of it already passed.
 *
 * A position in pixels does not stay on the same text: the height of a wrapped line is only an estimate until
 * it is drawn, and it depends on the font and on the width of the editor.
 */

// The line each editor has to go back to when it can: a hidden one has no layout, so it cannot scroll.
const keptTopLines = new WeakMap();

export const getTopLine = (editor) => {
  if (keptTopLines.has(editor)) return keptTopLines.get(editor);

  // Not getScrollInfo(): it reads the element, which loses its scroll while it is hidden.
  const top = editor.getDoc().scrollTop;
  const line = editor.lineAtHeight(top, 'local');
  return { line, offset: top - editor.heightAtLine(line, 'local') };
};

export const keepTopLine = (editor) => {
  keptTopLines.set(editor, getTopLine(editor));
};

export const forgetTopLine = (editor) => {
  keptTopLines.delete(editor);
};

// Drawing the destination measures its lines, which can move the text again: a few rounds settle it.
const MAX_ROUNDS = 5;

export const scrollToTopLine = (editor, topLine) => {
  if (editor.getWrapperElement().offsetHeight === 0) {
    keptTopLines.set(editor, topLine);
    return;
  }

  forgetTopLine(editor);
  const heightAtTop = () => editor.heightAtLine(topLine.line, 'local') + topLine.offset;
  for (let round = 0; round < MAX_ROUNDS; round++) {
    const target = heightAtTop();
    editor.scrollTo(null, target);
    if (Math.abs(heightAtTop() - target) < 1) return;
  }
};
