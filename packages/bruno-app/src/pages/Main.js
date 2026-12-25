import { Provider } from 'react-redux';
import { AppProvider } from 'providers/App';
import { ToastProvider } from 'providers/Toaster';
import { HotkeysProvider } from 'providers/Hotkeys';
import { PromptVariablesProvider } from 'providers/PromptVariables';
import { SetAsVariableProvider } from 'providers/SetAsVariable';
import ReduxStore from 'providers/ReduxStore';
import { AppThemeProvider } from 'providers/Theme/index';
import ErrorBoundary from './ErrorBoundary';

import '../styles/globals.css';
import 'codemirror/lib/codemirror.css';
import 'graphiql/graphiql.min.css';
import 'react-tooltip/dist/react-tooltip.css';
import '@usebruno/graphql-docs/dist/esm/index.css';
import '@fontsource/inter/100.css';
import '@fontsource/inter/200.css';
import '@fontsource/inter/300.css';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import '@fontsource/inter/800.css';
import '@fontsource/inter/900.css';
import { setupPolyfills } from 'utils/common/setupPolyfills';
import { APP_NAME } from 'utils/branding';
import { useTranslation } from 'react-i18next';
setupPolyfills();

function Main({ children }) {
  const { t } = useTranslation();
  if (!window.ipcRenderer) {
    return (
      <div class="bg-red-100 border border-red-400 text-red-700 px-4 py-3 mx-10 my-10 rounded relative" role="alert">
        <strong class="font-bold">ERROR:</strong>
        <span className="block inline ml-1">{t('APP.IPCRENDERER_NOT_FOUND_IN_WINDOW_OBJECT')}</span>
        <div>
          {t('APP.YOU_MOST_LIKELY_OPENED_INSIDE_YOUR', { APP_NAME })}
        </div>
      </div>
    );
  }

  return (
    <ErrorBoundary>
      <Provider store={ReduxStore}>
        <AppThemeProvider>
          <ToastProvider>
            <PromptVariablesProvider>
              <AppProvider>
                <HotkeysProvider>
                  <SetAsVariableProvider>
                    {children}
                  </SetAsVariableProvider>
                </HotkeysProvider>
              </AppProvider>
            </PromptVariablesProvider>
          </ToastProvider>
        </AppThemeProvider>
      </Provider>
    </ErrorBoundary>
  );
}

export default Main;
