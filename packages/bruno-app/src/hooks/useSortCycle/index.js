import { useCallback } from 'react';
import { IconArrowUp, IconArrowDown } from '@tabler/icons';
import { useTranslation } from 'react-i18next';
import { usePersistedState } from 'hooks/usePersistedState';

const NEXT_MODE = {
  default: 'asc',
  asc: 'desc',
  desc: 'default'
};

const ICON_BY_MODE = {
  default: null,
  asc: IconArrowUp,
  desc: IconArrowDown
};

const LABEL_BY_MODE_KEYS = {
  default: 'APP.DEFAULT_ORDER',
  asc: 'APP.SORTED_A_Z',
  desc: 'APP.SORTED_Z_A'
};

export const useSortCycle = ({ storageKey, defaultMode = 'default' }) => {
  const { t } = useTranslation();
  const [sortMode, setSortMode] = usePersistedState({ key: storageKey, default: defaultMode });

  const cycleSortMode = useCallback(() => {
    setSortMode((prev) => NEXT_MODE[prev] || 'default');
  }, [setSortMode]);

  return {
    sortMode,
    cycleSortMode,
    SortIcon: ICON_BY_MODE[sortMode],
    sortLabel: LABEL_BY_MODE_KEYS[sortMode] ? t(LABEL_BY_MODE_KEYS[sortMode]) : undefined
  };
};
