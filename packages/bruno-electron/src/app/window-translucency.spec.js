const { windowTranslucencyOptions } = require('./window-translucency');

const on = { transparentWindow: true };
const system = { prefersReducedTransparency: false };

describe('windowTranslucencyOptions', () => {
  it('keeps the window opaque unless the preference is on', () => {
    expect(windowTranslucencyOptions(undefined, { ...system, platform: 'linux' })).toBeNull();
    expect(windowTranslucencyOptions({ transparentWindow: false }, { ...system, platform: 'linux' })).toBeNull();
  });

  it('respects a system that asks for reduced transparency', () => {
    expect(windowTranslucencyOptions(on, { platform: 'darwin', prefersReducedTransparency: true })).toBeNull();
  });

  it('uses each platform\'s own way of seeing through the window', () => {
    expect(windowTranslucencyOptions(on, { ...system, platform: 'linux' })).toEqual({ transparent: true, backgroundColor: '#00000000' });
    expect(windowTranslucencyOptions(on, { ...system, platform: 'darwin' })).toMatchObject({ vibrancy: 'under-window' });
    expect(windowTranslucencyOptions(on, { ...system, platform: 'win32', osRelease: '10.0.22631' })).toMatchObject({ backgroundMaterial: 'acrylic' });
  });

  it('stays opaque on Windows builds without background materials', () => {
    expect(windowTranslucencyOptions(on, { ...system, platform: 'win32', osRelease: '10.0.19045' })).toBeNull();
  });
});
