import { getTopLine, keepTopLine, scrollToTopLine } from './top-line';

/**
 * Refreshes a CodeMirror editor when its container size changes.
 * CodeMirror measures its DOM during refresh(), so resize callbacks are
 * coalesced into a single animation frame to avoid repeated layout work.
 * The line at the top of the view stays there, although its position in pixels changes.
 *
 * @param {Object} editor - CodeMirror editor instance
 * @param {HTMLElement} element - Element whose size changes should refresh the editor
 * @returns {Function} Cleanup function
 */
export const setupCodeMirrorResizeRefresh = (editor, element) => {
  if (!editor || !element || typeof ResizeObserver === 'undefined') {
    return () => {};
  }

  let resizeRefreshFrameId = null;

  const resizeObserver = new ResizeObserver(() => {
    if (resizeRefreshFrameId) {
      cancelAnimationFrame(resizeRefreshFrameId);
    }

    // A hidden editor has no heights to measure. It is refreshed when it gets its size back.
    if (element.offsetHeight === 0) return;

    // Kept before the next frame: an editor that was hidden comes back at 0 and tells so by then.
    keepTopLine(editor);
    resizeRefreshFrameId = requestAnimationFrame(() => {
      const topLine = getTopLine(editor);
      editor.refresh();
      scrollToTopLine(editor, topLine);
      resizeRefreshFrameId = null;
    });
  });

  resizeObserver.observe(element);

  return () => {
    resizeObserver.disconnect();

    if (resizeRefreshFrameId) {
      cancelAnimationFrame(resizeRefreshFrameId);
      resizeRefreshFrameId = null;
    }
  };
};
