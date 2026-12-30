/**
 * Every value of the active theme as a CSS custom property on the document root, named after its path in the
 * theme object: `theme.codemirror.gutter.bg` becomes `--t-codemirror-gutter-bg`. Styles that read
 * `var(--t-…)` instead of interpolating the theme are generated once, so switching themes only rewrites these
 * properties and the browser repaints without re-rendering styled-components.
 */
export const themeVariableName = (path) => `--t-${path.join('-')}`;

export const flattenTheme = (theme, path = [], variables = {}) => {
  Object.entries(theme || {}).forEach(([key, value]) => {
    if (value && typeof value === 'object') {
      flattenTheme(value, [...path, key], variables);
    } else if (typeof value === 'string' || typeof value === 'number') {
      variables[themeVariableName([...path, key])] = String(value);
    }
  });
  return variables;
};

export const applyThemeVariables = (theme, element = document.documentElement) => {
  const variables = flattenTheme(theme);
  Object.entries(variables).forEach(([name, value]) => element.style.setProperty(name, value));
};
