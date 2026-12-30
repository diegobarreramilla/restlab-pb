import { useState, useEffect } from 'react';
import { IconLoader2 } from '@tabler/icons';
import { useTranslation } from 'react-i18next';

// Messages to cycle through while loading
const loadingMessageKeys = [
  'MESSAGES.LOADING_PROCESSING',
  'MESSAGES.LOADING_ANALYZING',
  'MESSAGES.LOADING_TRANSLATING',
  'MESSAGES.LOADING_PREPARING',
  'MESSAGES.LOADING_ALMOST'
];

const FullscreenLoader = ({ isLoading }) => {
  const { t } = useTranslation();
  const [loadingMessageKey, setLoadingMessageKey] = useState('');

  useEffect(() => {
    if (!isLoading) return;

    let messageIndex = 0;
    const interval = setInterval(() => {
      messageIndex = (messageIndex + 1) % loadingMessageKeys.length;
      setLoadingMessageKey(loadingMessageKeys[messageIndex]);
    }, 2000);

    setLoadingMessageKey(loadingMessageKeys[0]);

    return () => clearInterval(interval);
  }, [isLoading]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-white/80 dark:bg-zinc-900/80 backdrop-blur-sm transition-all duration-300" data-testid="import-collection-loader">
      <div className="flex flex-col items-center p-8 rounded-lg bg-white dark:bg-zinc-800 shadow-lg max-w-md text-center">
        <IconLoader2 className="animate-spin h-12 w-12 mb-4" strokeWidth={1.5} />
        <h3 className="text-lg font-medium text-zinc-900 dark:text-zinc-50 mb-2">{loadingMessageKey && t(loadingMessageKey)}</h3>
        <p className="text-zinc-500 dark:text-zinc-400">
          {t('SIDEBAR.THIS_MAY_TAKE_A_MOMENT_DEPENDING')}
        </p>
      </div>
    </div>
  );
};

export default FullscreenLoader;
