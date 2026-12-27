import { setupCodeMirrorResizeRefresh } from './resize';

const LINE_HEIGHT = 20;

const createEditor = (element) => {
  const doc = { scrollTop: 0 };
  return {
    refresh: jest.fn(),
    getDoc: () => doc,
    getWrapperElement: () => element,
    heightAtLine: (line) => line * LINE_HEIGHT,
    lineAtHeight: (top) => Math.floor(top / LINE_HEIGHT),
    scrollTo: (_, top) => {
      doc.scrollTop = top;
    }
  };
};

describe('setupCodeMirrorResizeRefresh', () => {
  const { ResizeObserver, requestAnimationFrame, cancelAnimationFrame } = global;
  let notifyResize;
  let runFrame;

  beforeEach(() => {
    global.ResizeObserver = class {
      constructor(callback) {
        notifyResize = callback;
      }

      observe() {}
      disconnect() {}
    };
    runFrame = () => {};
    global.requestAnimationFrame = (callback) => {
      runFrame = callback;
      return 1;
    };
    global.cancelAnimationFrame = () => {
      runFrame = () => {};
    };
  });

  afterEach(() => {
    Object.assign(global, { ResizeObserver, requestAnimationFrame, cancelAnimationFrame });
  });

  it('does not refresh a hidden editor', () => {
    const element = { offsetHeight: 0 };
    const editor = createEditor(element);
    setupCodeMirrorResizeRefresh(editor, element);

    notifyResize();
    runFrame();

    expect(editor.refresh).not.toHaveBeenCalled();
  });

  it('comes back to its line when an editor shown again reports a scroll of 0', () => {
    const element = { offsetHeight: 300 };
    const editor = createEditor(element);
    setupCodeMirrorResizeRefresh(editor, element);
    editor.scrollTo(null, 40 * LINE_HEIGHT);

    notifyResize();
    editor.getDoc().scrollTop = 0;
    runFrame();

    expect(editor.refresh).toHaveBeenCalledTimes(1);
    expect(editor.getDoc().scrollTop).toBe(40 * LINE_HEIGHT);
  });
});
