import { forgetTopLine, getTopLine, keepTopLine, scrollToTopLine } from './top-line';

const ESTIMATED = 20;
const DRAWN = 50;

// Lines are ESTIMATED high until the editor scrolls near them, and DRAWN high from then on
const createEditor = ({ hidden = false } = {}) => {
  const heights = Array(100).fill(ESTIMATED);
  const doc = { scrollTop: 0 };
  const element = { offsetHeight: hidden ? 0 : 300 };
  const heightAtLine = (line) => heights.slice(0, line).reduce((sum, height) => sum + height, 0);
  const lineAtHeight = (top) => heights.findIndex((_, line) => heightAtLine(line + 1) > top);
  return {
    element,
    heightAtLine,
    lineAtHeight,
    getDoc: () => doc,
    getWrapperElement: () => element,
    scrollTo: (_, top) => {
      doc.scrollTop = top;
      const line = lineAtHeight(top);
      heights.fill(DRAWN, Math.max(0, line - 5), line + 5);
    }
  };
};

describe('top line of an editor', () => {
  it('comes back to the same line although drawing it changes the heights', () => {
    const editor = createEditor();

    scrollToTopLine(editor, { line: 40, offset: 7 });

    expect(getTopLine(editor)).toEqual({ line: 40, offset: 7 });
    expect(editor.getDoc().scrollTop).not.toBe(40 * ESTIMATED + 7);
  });

  it('keeps the line of a hidden editor until it can scroll', () => {
    const editor = createEditor({ hidden: true });

    scrollToTopLine(editor, { line: 40, offset: 0 });
    expect(editor.getDoc().scrollTop).toBe(0);
    expect(getTopLine(editor)).toEqual({ line: 40, offset: 0 });

    editor.element.offsetHeight = 300;
    scrollToTopLine(editor, getTopLine(editor));
    expect(editor.lineAtHeight(editor.getDoc().scrollTop)).toBe(40);
  });

  it('reads the scroll again once the kept line is forgotten', () => {
    const editor = createEditor();
    keepTopLine(editor);
    editor.scrollTo(null, 30 * ESTIMATED);
    expect(getTopLine(editor).line).toBe(0);

    forgetTopLine(editor);
    expect(getTopLine(editor).line).not.toBe(0);
  });
});
