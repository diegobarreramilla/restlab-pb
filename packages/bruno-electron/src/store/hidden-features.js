// Bruno features that RestLab does not offer yet. Their code stays, but their beta preference always
// reads off, so every control gated on it disappears, and Preferences › Beta leaves them out
// (the preload hands this list to the window). The e2e suite sets RESTLAB_SHOW_HIDDEN_FEATURES=true
// to keep testing them.
const HIDDEN_BETA_FEATURES = Object.freeze(['mock-server']);

const hiddenBetaFeatures = (env = process.env) => (
  env.RESTLAB_SHOW_HIDDEN_FEATURES === 'true' ? [] : [...HIDDEN_BETA_FEATURES]
);

// The stored value is left alone: only what the app reads is switched off.
const withHiddenFeaturesOff = (preferences, env = process.env) => {
  const hidden = hiddenBetaFeatures(env);
  if (!hidden.length) {
    return preferences;
  }

  const beta = { ...preferences.beta };
  hidden.forEach((feature) => {
    beta[feature] = false;
  });
  return { ...preferences, beta };
};

module.exports = {
  HIDDEN_BETA_FEATURES,
  hiddenBetaFeatures,
  withHiddenFeaturesOff
};
