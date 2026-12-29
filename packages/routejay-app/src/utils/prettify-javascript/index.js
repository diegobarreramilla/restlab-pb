/**
 * Prettier and its Babel parser weigh about 770 KB and only format JavaScript responses, so they load the first
 * time one is shown. Until then the text is returned as it came; `subscribeToJavaScriptFormatter` tells the
 * views to format it again once prettier is ready.
 */
let prettier = null;
let loading = null;
const listeners = new Set();

export const loadJavaScriptFormatter = () => {
  if (!loading) {
    loading = Promise.all([import('prettier/standalone'), import('prettier/parser-babel')]).then(([standalone, babel]) => {
      prettier = { format: (standalone.default || standalone).format, babel: babel.default || babel };
      listeners.forEach((listener) => listener());
    });
  }
  return loading;
};

export const isJavaScriptFormatterReady = () => prettier !== null;

export const subscribeToJavaScriptFormatter = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const prettifyJavaScriptString = (jsString) => {
  if (typeof jsString !== 'string') return jsString;
  if (!prettier) {
    loadJavaScriptFormatter();
    return jsString;
  }

  try {
    return prettier.format(jsString, {
      parser: 'babel',
      plugins: [prettier.babel],
      semi: true,
      singleQuote: true,
      tabWidth: 2,
      trailingComma: 'none',
      printWidth: 120
    });
  } catch (error) {
    // If prettier fails, return the original string
    return jsString;
  }
};
