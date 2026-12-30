// Windows 11 22H2, the first build with backgroundMaterial.
const FIRST_WINDOWS_BUILD_WITH_MATERIALS = 22621;

const TRANSPARENT = '#00000000';

/**
 * The BrowserWindow options for a see-through window, or null when the window must stay opaque: the
 * preference is off, the system asks for reduced transparency, or the platform cannot blur behind
 * the window. Transparency is fixed when the window is created, so a change takes a restart.
 */
const windowTranslucencyOptions = (appearance, { platform, osRelease, prefersReducedTransparency }) => {
  if (appearance?.transparentWindow !== true || prefersReducedTransparency) return null;

  if (platform === 'darwin') {
    return { vibrancy: 'under-window', visualEffectState: 'active', backgroundColor: TRANSPARENT };
  }
  if (platform === 'win32') {
    const build = Number(String(osRelease).split('.')[2]);
    return build >= FIRST_WINDOWS_BUILD_WITH_MATERIALS ? { backgroundMaterial: 'acrylic', backgroundColor: TRANSPARENT } : null;
  }
  if (platform === 'linux') {
    return { transparent: true, backgroundColor: TRANSPARENT };
  }
  return null;
};

module.exports = { windowTranslucencyOptions };
