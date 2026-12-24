import type { ElectronApplication, Page } from '@playwright/test';

/**
 * Window size used by every benchmark.
 *
 * The isolated test profile can persist a 1280x400 window state, which clips
 * menus and changes how much of the sidebar is rendered. A fixed size keeps
 * runs comparable and keeps the UI usable. A screen smaller than that (GitHub's
 * runners) gets a window as large as fits.
 */
export const BENCHMARK_WINDOW = { width: 1280, height: 800 };

export async function setBenchmarkWindowSize(electronApp: ElectronApplication, page?: Page): Promise<void> {
  await electronApp.evaluate(({ BrowserWindow, screen }, size) => {
    const win = BrowserWindow.getAllWindows()[0];
    if (!win) {
      throw new Error('benchmark: no BrowserWindow to resize');
    }
    const { workArea } = screen.getDisplayMatching(win.getBounds());
    const [outerWidth, outerHeight] = win.getSize();
    const [innerWidth, innerHeight] = win.getContentSize();
    win.setPosition(workArea.x, workArea.y);
    win.setContentSize(
      Math.min(size.width, workArea.width - (outerWidth - innerWidth)),
      Math.min(size.height, workArea.height - (outerHeight - innerHeight))
    );
  }, BENCHMARK_WINDOW);

  if (page) {
    // The renderer learns the new size a moment later
    const [width, height] = await electronApp.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].getContentSize());
    await page.waitForFunction(
      (size) => Math.abs(window.innerWidth - size.width) <= 1 && Math.abs(window.innerHeight - size.height) <= 1,
      { width, height }
    );
  }
}
