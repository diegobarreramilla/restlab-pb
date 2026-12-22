const { HIDDEN_BETA_FEATURES, hiddenBetaFeatures, withHiddenFeaturesOff } = require('./hidden-features');

describe('hidden features', () => {
  it('hides the mock servers', () => {
    expect(HIDDEN_BETA_FEATURES).toEqual(['mock-server']);
    expect(hiddenBetaFeatures({})).toEqual(['mock-server']);
  });

  it('reads a hidden feature as off even when it was saved on', () => {
    const preferences = { beta: { 'mock-server': true, 'openapi-sync': true }, layout: { showTabBar: true } };

    expect(withHiddenFeaturesOff(preferences, {})).toEqual({
      beta: { 'mock-server': false, 'openapi-sync': true },
      layout: { showTabBar: true }
    });
    expect(preferences.beta['mock-server']).toBe(true);
  });

  it('switches a hidden feature off when no beta block was saved', () => {
    expect(withHiddenFeaturesOff({}, {}).beta).toEqual({ 'mock-server': false });
  });

  it('shows everything when RESTLAB_SHOW_HIDDEN_FEATURES is true', () => {
    const env = { RESTLAB_SHOW_HIDDEN_FEATURES: 'true' };
    const preferences = { beta: { 'mock-server': true } };

    expect(hiddenBetaFeatures(env)).toEqual([]);
    expect(withHiddenFeaturesOff(preferences, env)).toBe(preferences);
  });

  it('keeps hiding for any other value of the variable', () => {
    expect(hiddenBetaFeatures({ RESTLAB_SHOW_HIDDEN_FEATURES: '1' })).toEqual(['mock-server']);
  });
});
